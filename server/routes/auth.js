const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { query, transaction } = require('../db');
const { signCustomer, setCustomerCookie, clearSessionCookies, requireCustomer } = require('../session');
const { authLimiter, IS_PROD } = require('../security');
const { sendPasswordReset } = require('../mailer');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = (v, max = 255) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

router.post('/register', authLimiter, async (req, res, next) => {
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
    const token = signCustomer(user);
    setCustomerCookie(req, res, token);
    res.status(201).json({ user, token });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with this email already exists.' });
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const email = str(req.body && req.body.email, 180).toLowerCase();
    const password = typeof (req.body || {}).password === 'string' ? req.body.password : '';
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const rows = await query('SELECT id, name, email, phone, password_hash FROM customers WHERE email = ? LIMIT 1', [email]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const { password_hash: _omit, ...user } = rows[0];
    const token = signCustomer(user);
    setCustomerCookie(req, res, token);
    res.json({ user, token });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearSessionCookies(res);
  res.json({ ok: true });
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = str(req.body && req.body.email, 180).toLowerCase();
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    const rows = await query('SELECT id, email FROM customers WHERE email = ? LIMIT 1', [email]);
    let devToken = null;
    if (rows.length) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      // Let MySQL compute expiry so no JS Date/UTC vs local-timezone drift occurs.
      await query(
        'INSERT INTO password_resets (customer_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))',
        [rows[0].id, sha256(rawToken)]
      );
      const sent = await sendPasswordReset(rows[0].email, rawToken);
      if (!sent && !IS_PROD) devToken = rawToken;
    }
    // Always respond identically to avoid disclosing whether the email is registered.
    res.json({ ok: true, message: 'If that email is registered, a reset link has been sent.', ...(devToken ? { devToken } : {}) });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const token = str(req.body && req.body.token, 128);
    const password = typeof (req.body || {}).password === 'string' ? req.body.password : '';
    if (!token || password.length < 8 || password.length > 100) {
      return res.status(400).json({ error: 'Invalid token or password must be 8–100 characters.' });
    }
    const hash = await bcrypt.hash(password, 12);
    const tokenHash = sha256(token);
    const done = await transaction(async (conn) => {
      const [rows] = await conn.execute(
        'SELECT id, customer_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() LIMIT 1 FOR UPDATE',
        [tokenHash]
      );
      if (!rows.length) return false;
      await conn.execute('UPDATE customers SET password_hash = ? WHERE id = ?', [hash, rows[0].customer_id]);
      await conn.execute('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [rows[0].id]);
      return true;
    });
    if (!done) return res.status(400).json({ error: 'Reset link is invalid or has expired.' });
    clearSessionCookies(res);
    res.json({ ok: true, message: 'Password updated. Please sign in.' });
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
