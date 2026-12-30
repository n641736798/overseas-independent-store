const express = require('express');
const crypto = require('crypto');
const { query, transaction, checkConnection } = require('../db');
const { optionalCustomer } = require('../session');
const { apiLimiter, authLimiter, orderLimiter } = require('../security');
const { MODE: PAYMENT_MODE, createCheckoutSession } = require('../payment');
const { sendOrderConfirmation } = require('../mailer');

const router = express.Router();
router.use(optionalCustomer);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FREE_SHIPPING = Number(process.env.FREE_SHIPPING_THRESHOLD || 99);
const SHIPPING_FEE = Number(process.env.SHIPPING_FEE || 9.9);
const CURRENCY = process.env.CURRENCY || 'USD';

function str(v, max = 255) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function makeOrderNo() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `NW-${ymd}-${rand}`;
}

router.use(apiLimiter);

router.get('/health', async (_req, res) => {
  const db = await checkConnection();
  res.status(db.ok ? 200 : 503).json({ status: db.ok ? 'ok' : 'error', database: db });
});

router.get('/config', async (_req, res, next) => {
  try {
    const categories = await query('SELECT id, slug, name, description FROM categories ORDER BY sort_order, id');
    res.json({
      storeName: process.env.STORE_NAME || 'NORTHWIND GOODS',
      currency: CURRENCY,
      freeShippingThreshold: FREE_SHIPPING,
      shippingFee: SHIPPING_FEE,
      paymentMode: PAYMENT_MODE,
      categories,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT c.id, c.slug, c.name, c.description,
              COUNT(p.id) AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.active = 1
       GROUP BY c.id
       ORDER BY c.sort_order, c.id`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const category = str(req.query.category, 64);
    const q = str(req.query.q, 100);
    const sort = str(req.query.sort, 32);
    const featured = req.query.featured === '1';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 24));

    const where = ['p.active = 1'];
    const params = [];
    if (category) {
      where.push('c.slug = ?');
      params.push(category);
    }
    if (q) {
      where.push('(p.name LIKE ? OR p.subtitle LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (featured) where.push('p.featured = 1');

    const orderMap = {
      'price-asc': 'p.price ASC, p.id ASC',
      'price-desc': 'p.price DESC, p.id DESC',
      newest: 'p.created_at DESC, p.id DESC',
      featured: 'p.featured DESC, p.id ASC',
    };
    const orderBy = orderMap[sort] || 'p.featured DESC, p.id ASC';

    const whereSql = where.join(' AND ');
    const countRows = await query(
      `SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.category_id WHERE ${whereSql}`,
      params
    );
    const total = countRows[0].total;
    const rows = await query(
      `SELECT p.id, p.sku, p.slug, p.name, p.subtitle, p.description,
              p.price, p.compare_at_price, p.stock, p.image_url, p.badge, p.featured,
              c.id AS category_id, c.slug AS category_slug, c.name AS category_name
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.json({ items: rows, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.slug = ? AND p.active = 1 LIMIT 1`,
      [str(req.params.slug, 120)]
    );
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.post('/orders', orderLimiter, async (req, res, next) => {
  try {
    const stripeMode = PAYMENT_MODE === 'stripe';
    const body = req.body || {};
    const customerName = str(body.customerName, 120);
    const customerEmail = str(body.customerEmail, 180).toLowerCase();
    const phone = str(body.phone, 40);
    const shippingAddress = str(body.shippingAddress, 255);
    const city = str(body.city, 100);
    const state = str(body.state, 100);
    const postalCode = str(body.postalCode, 32);
    const country = str(body.country, 100);
    const note = str(body.note, 500);
    const items = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !EMAIL_RE.test(customerEmail) || !shippingAddress || !city || !country) {
      return res.status(400).json({ error: 'Please fill in all required shipping fields with a valid email.' });
    }
    if (!items.length || items.length > 30) {
      return res.status(400).json({ error: 'Cart is empty or has too many items.' });
    }

    // Merge duplicate product IDs and validate quantities
    const wanted = new Map();
    for (const item of items) {
      const id = Number(item.productId);
      const qty = Number(item.quantity);
      if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 99) {
        return res.status(400).json({ error: 'Invalid cart item.' });
      }
      wanted.set(id, (wanted.get(id) || 0) + qty);
    }

    const orderNo = makeOrderNo();
    const result = await transaction(async (conn) => {
      const ids = [...wanted.keys()];
      const placeholders = ids.map(() => '?').join(',');
      const [products] = await conn.execute(
        `SELECT id, name, sku, image_url, price, stock FROM products
         WHERE active = 1 AND id IN (${placeholders}) FOR UPDATE`,
        ids
      );
      if (products.length !== ids.length) {
        const err = new Error('One or more products are no longer available.');
        err.status = 400;
        throw err;
      }

      let subtotal = 0;
      const lines = [];
      for (const p of products) {
        const qty = wanted.get(p.id);
        // In Stripe mode, stock is deducted atomically in the verified payment webhook.
        if (!stripeMode && qty > p.stock) {
          const err = new Error(`Insufficient stock for "${p.name}" (${p.stock} available).`);
          err.status = 409;
          throw err;
        }
        const unitPrice = round2(p.price);
        const lineTotal = round2(unitPrice * qty);
        subtotal = round2(subtotal + lineTotal);
        lines.push({ p, qty, unitPrice, lineTotal });
        if (!stripeMode) await conn.execute('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, p.id]);
      }

      const shippingFee = subtotal >= FREE_SHIPPING ? 0 : SHIPPING_FEE;
      const total = round2(subtotal + shippingFee);
      const status = stripeMode ? 'awaiting_payment' : 'pending';

      const [orderResult] = await conn.execute(
        `INSERT INTO orders
          (order_no, customer_id, customer_name, customer_email, phone, shipping_address, city, state, postal_code,
           country, note, subtotal, shipping_fee, total, currency, status, payment_provider)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderNo, req.customer ? req.customer.id : null, customerName, customerEmail, phone,
         shippingAddress, city, state, postalCode, country, note, subtotal, shippingFee, total,
         CURRENCY, status, stripeMode ? 'stripe' : 'demo']
      );
      const orderId = orderResult.insertId;

      for (const line of lines) {
        await conn.execute(
          `INSERT INTO order_items
            (order_id, product_id, product_name, sku, image_url, unit_price, quantity, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [orderId, line.p.id, line.p.name, line.p.sku, line.p.image_url,
           line.unitPrice, line.qty, line.lineTotal]
        );
      }
      return {
        id: orderId, orderNo, subtotal, shippingFee, total, currency: CURRENCY, status,
        customerName, customerEmail,
        items: lines.map((l) => ({
          product_name: l.p.name, sku: l.p.sku, unit_price: l.unitPrice, quantity: l.qty, line_total: l.lineTotal,
        })),
      };
    });

    if (stripeMode) {
      const session = await createCheckoutSession(result, result.items);
      await query('UPDATE orders SET payment_ref = ? WHERE id = ?', [session.id, result.id]);
      return res.status(201).json({
        checkoutUrl: session.url,
        order: { orderNo: result.orderNo, total: result.total, currency: result.currency, status: result.status },
      });
    }

    sendOrderConfirmation(result, result.items);
    res.status(201).json({
      order: { orderNo: result.orderNo, subtotal: result.subtotal, shippingFee: result.shippingFee, total: result.total, currency: result.currency },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:orderNo', authLimiter, async (req, res, next) => {
  try {
    const orderNo = str(req.params.orderNo, 32);
    const email = str(req.query.email, 180).toLowerCase();
    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Enter the email used at checkout.' });
    }
    const rows = await query(
      'SELECT * FROM orders WHERE order_no = ? AND customer_email = ? LIMIT 1',
      [orderNo, email]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found.' });
    const items = await query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [rows[0].id]);
    res.json({ order: rows[0], items });
  } catch (err) {
    next(err);
  }
});

router.post('/newsletter', authLimiter, async (req, res, next) => {
  try {
    const email = str(req.body && req.body.email, 180).toLowerCase();
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    await query('INSERT IGNORE INTO subscribers (email) VALUES (?)', [email]);
    res.status(201).json({ ok: true, message: 'You are on the list.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
