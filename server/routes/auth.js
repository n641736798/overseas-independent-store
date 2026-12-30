const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { signCustomer, requireCustomer } = require('../auth');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = (v, max = 255) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

router.post('/register', async (req, res, next) => {
  try {
    const body = req.body || {};
    const name = str(body.name, 120);
    const email = str(body.email, 180).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const phone = str(body.phone, 40);

    if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (password.length < 8 || password.length > 100) return res.status(400).json({ error: 'Password must be 8–100 characters.' });

    const exists = await query('SELECT id FROM customers WHERE email = ? LIMIT 1', [email]);
    if (exists.length) return res.status(409).json({ error: 'An account with this email already exists.' });

    const hash = await bcrypt.hash(password, 12);
    const result = await query(
      'INSERT INTO customers (name, email, password_hash, phone) VALUES (?, ?, ?, ?)',
      [name, email, hash, phone]
    );
    const user = { id: result.insertId, name, email, phone };
    res.status(201).json({ user, token: signCustomer(user) });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with this email already exists.' });
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = str(req.body && req.body.email, 180).toLowerCase();
    const password = typeof (req.body || {}).password === 'string' ? req.body.password : '';
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const rows = await query('SELECT id, name, email, phone, password_hash FROM customers WHERE email = ? LIMIT 1', [email]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const { password_hash: _omit, ...user } = rows[0];
    res.json({ user, token: signCustomer(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireCustomer, async (req, res, next) => {
  try {
    const rows = await query('SELECT id, name, email, phone, created_at FROM customers WHERE id = ? LIMIT 1', [req.customer.id]);
    if (!rows.length) return res.status(401).json({ error: 'Account no longer exists.' });
    res.json({ user: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', requireCustomer, async (req, res, next) => {
  try {
    const orders = await query('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 50', [req.customer.id]);
    const items = orders.length
      ? await query(
          `SELECT i.* FROM order_items i JOIN orders o ON o.id = i.order_id
           WHERE o.customer_id = ? ORDER BY i.id`,
          [req.customer.id]
        )
      : [];
    const grouped = new Map();
    for (const it of items) {
      if (!grouped.has(it.order_id)) grouped.set(it.order_id, []);
      grouped.get(it.order_id).push(it);
    }
    res.json(orders.map((o) => ({ ...o, items: grouped.get(o.id) || [] })));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
