/**
 * Stripe webhook handler (mounted with express.raw before JSON parsing).
 * Verifies the signature, then fulfills stock atomically on completed payment.
 */
const express = require('express');
const { query, transaction } = require('./db');
const { constructWebhookEvent, refundPaymentIntent } = require('./payment');
const { sendOrderConfirmation } = require('./mailer');
const { logEvent } = require('./security');

const router = express.Router();

router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const signature = req.headers['stripe-signature'];
  if (!signature) return res.status(400).json({ error: 'Missing Stripe signature.' });
  let event;
  try {
    event = constructWebhookEvent(req.body, signature);
    if (!event) return res.status(400).json({ error: 'Stripe payments are not enabled.' });
  } catch (err) {
    logEvent('error', `stripe webhook signature verification failed: ${err.message}`);
    return res.status(400).json({ error: 'Invalid signature.' });
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const orderId = Number(session.metadata && session.metadata.order_id);
      if (!Number.isInteger(orderId) || orderId <= 0) return res.json({ received: true });

      const outcome = await transaction(async (conn) => {
        const [orders] = await conn.execute('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
        if (!orders.length || orders[0].status !== 'awaiting_payment') return { skipped: true };
        const order = orders[0];
        const [items] = await conn.execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [orderId]);
        const ids = [...new Set(items.map((i) => Number(i.product_id)))].sort((a, b) => a - b);
        if (!ids.length) return { skipped: true };

        const placeholders = ids.map(() => '?').join(',');
        const [products] = await conn.execute(
          `SELECT id, name, stock FROM products WHERE id IN (${placeholders}) ORDER BY id FOR UPDATE`,
          ids
        );
        const byId = new Map(products.map((p) => [p.id, p]));
        const needed = new Map();
        for (const item of items) needed.set(Number(item.product_id), (needed.get(Number(item.product_id)) || 0) + Number(item.quantity));
        for (const [pid, qty] of needed) {
          const product = byId.get(pid);
          if (!product || qty > product.stock) {
            await conn.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", [orderId]);
            return { insufficient: true, order };
          }
        }
        for (const [pid, qty] of needed) {
          await conn.execute('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, pid]);
        }
        await conn.execute(
          "UPDATE orders SET status = 'paid', payment_ref = ? WHERE id = ?",
          [String(session.id || ''), orderId]
        );
        return { fulfilled: true, order, items };
      });

      if (outcome.insufficient) {
        logEvent('error', `stripe order ${outcome.order.order_no} cancelled: stock changed before payment settled`);
        await refundPaymentIntent(session.payment_intent);
      } else if (outcome.fulfilled) {
        sendOrderConfirmation(outcome.order, outcome.items);
        logEvent('audit', `stripe payment fulfilled order ${outcome.order.order_no}`);
      }
    } else if (event.type === 'checkout.session.expired') {
      const orderId = Number(event.data.object.metadata && event.data.object.metadata.order_id);
      if (Number.isInteger(orderId) && orderId > 0) {
        await query("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'awaiting_payment'", [orderId]);
      }
    }
    res.json({ received: true });
  } catch (err) {
    logEvent('error', `stripe webhook processing failed: ${err.message}`);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
});

module.exports = router;
