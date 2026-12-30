/**
 * Optional Stripe Checkout integration.
 * PAYMENT_MODE=demo keeps the existing demo checkout behavior; PAYMENT_MODE=stripe
 * redirects buyers to Stripe and fulfills stock on the verified webhook.
 */
const Stripe = require('stripe');

const MODE = process.env.PAYMENT_MODE === 'stripe' ? 'stripe' : 'demo';
const SECRET = process.env.STRIPE_SECRET_KEY || '';
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

if (MODE === 'stripe' && (!SECRET.startsWith('sk_') || !WEBHOOK_SECRET.startsWith('whsec_'))) {
  throw new Error('PAYMENT_MODE=stripe requires STRIPE_SECRET_KEY (sk_...) and STRIPE_WEBHOOK_SECRET (whsec_...).');
}

const stripe = MODE === 'stripe' ? new Stripe(SECRET) : null;

async function createCheckoutSession(order, items) {
  if (!stripe) return null;
  return stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: order.customer_email,
    client_reference_id: String(order.id),
    metadata: { order_no: order.order_no, order_id: String(order.id) },
    line_items: items.map((i) => ({
      quantity: Number(i.quantity),
      price_data: {
        currency: (order.currency || 'USD').toLowerCase(),
        unit_amount: Math.round(Number(i.unit_price) * 100),
        product_data: { name: i.product_name, metadata: { sku: i.sku } },
      },
    })),
    shipping_options: [
      {
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: { amount: Math.round(Number(order.shipping_fee) * 100), currency: (order.currency || 'USD').toLowerCase() },
          display_name: 'Standard shipping',
        },
      },
    ],
    success_url: `${APP_URL}/?checkout=success&order=${encodeURIComponent(order.order_no)}`,
    cancel_url: `${APP_URL}/?checkout=cancelled&order=${encodeURIComponent(order.order_no)}`,
  });
}

function constructWebhookEvent(rawBody, signature) {
  if (!stripe) return null;
  return stripe.webhooks.constructEvent(rawBody, signature, WEBHOOK_SECRET);
}

async function refundPaymentIntent(paymentIntentId, reason = 'Out of stock after payment') {
  if (!stripe || !paymentIntentId) return false;
  try {
    await stripe.refunds.create({ payment_intent: paymentIntentId, reason: 'requested_by_customer', metadata: { reason } });
    return true;
  } catch {
    return false;
  }
}

module.exports = { MODE, createCheckoutSession, constructWebhookEvent, refundPaymentIntent };
