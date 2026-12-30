const express = require('express');
const bcrypt = require('bcryptjs');
const { query, transaction } = require('../db');
const { signAdmin, setAdminCookie, clearSessionCookies, requireAdmin } = require('../session');
const { adminLoginLimiter, apiLimiter, logEvent } = require('../security');

const router = express.Router();

function str(v, max = 255) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

async function audit(req, action, target, detail = '') {
  try {
    await query(
      'INSERT INTO admin_audit_logs (admin_id, action, target, detail, ip) VALUES (?, ?, ?, ?, ?)',
      [req.admin && req.admin.id, action, str(target, 128), str(detail, 500), str(req.ip, 64)]
    );
  } catch (err) {
    logEvent('error', `audit log failed: ${err.message}`);
  }
}

router.post('/login', adminLoginLimiter, async (req, res, next) => {
  try {
    const email = str(req.body && req.body.email, 180).toLowerCase();
    const password = str(req.body && req.body.password, 120);
    if (!email || !password) return res.status(400).json({ error: 'Email and password required.' });
    const rows = await query('SELECT id, email, password_hash FROM admins WHERE email = ? LIMIT 1', [email]);
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const admin = { id: rows[0].id, email: rows[0].email };
    const token = signAdmin(admin);
    setAdminCookie(req, res, token);
    logEvent('audit', `admin login ${admin.email} from ${req.ip}`);
    res.json({ token, email: admin.email });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearSessionCookies(res);
  res.json({ ok: true });
});

router.use(apiLimiter, requireAdmin);

router.get('/overview', async (_req, res, next) => {
  try {
    const [orderStats] = await query(
      `SELECT COUNT(*) AS order_count,
              COALESCE(SUM(CASE WHEN status NOT IN ('cancelled', 'awaiting_payment') THEN total ELSE 0 END), 0) AS revenue
       FROM orders`
    );
    const [productStats] = await query(
      'SELECT COUNT(*) AS product_count, SUM(CASE WHEN stock < 10 THEN 1 ELSE 0 END) AS low_stock FROM products WHERE active = 1'
    );
    const [subStats] = await query('SELECT COUNT(*) AS subscriber_count FROM subscribers');
    const [custStats] = await query('SELECT COUNT(*) AS customer_count FROM customers');
    const recentOrders = await query('SELECT * FROM orders ORDER BY id DESC LIMIT 8');
    res.json({
      orderCount: orderStats.order_count,
      revenue: orderStats.revenue,
      productCount: productStats.product_count,
      lowStock: productStats.low_stock || 0,
      subscriberCount: subStats.subscriber_count,
      customerCount: custStats.customer_count,
      recentOrders,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT p.*, c.name AS category_name FROM products p
       JOIN categories c ON c.id = p.category_id
       ORDER BY p.id DESC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

function validateProduct(body, partial = false) {
  const data = {};
  if (!partial || body.name !== undefined) data.name = str(body.name, 180);
  if (!partial || body.sku !== undefined) data.sku = str(body.sku, 64);
  if (!partial || body.slug !== undefined) {
    data.slug = str(body.slug, 120).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }
  if (!partial || body.subtitle !== undefined) data.subtitle = str(body.subtitle, 255);
  if (!partial || body.description !== undefined) data.description = str(body.description, 4000);
  if (!partial || body.categoryId !== undefined) data.category_id = Number(body.categoryId);
  if (!partial || body.price !== undefined) data.price = Number(body.price);
  if (body.compareAtPrice !== undefined) data.compare_at_price = body.compareAtPrice === '' || body.compareAtPrice === null ? null : Number(body.compareAtPrice);
  if (!partial || body.stock !== undefined) data.stock = Number(body.stock);
  if (body.imageUrl !== undefined) data.image_url = str(body.imageUrl, 255);
  if (body.badge !== undefined) data.badge = str(body.badge, 40);
  if (body.featured !== undefined) data.featured = body.featured ? 1 : 0;
  if (body.active !== undefined) data.active = body.active ? 1 : 0;

  if (!partial || body.name !== undefined) if (!data.name) return { error: 'Product name is required.' };
  if (!partial || body.sku !== undefined) if (!data.sku) return { error: 'SKU is required.' };
  if (!partial || body.slug !== undefined) if (!data.slug) return { error: 'Valid slug is required.' };
  if (!partial || body.price !== undefined) if (!Number.isFinite(data.price) || data.price < 0) return { error: 'Invalid price.' };
  if (!partial || body.stock !== undefined) if (!Number.isInteger(data.stock) || data.stock < 0) return { error: 'Invalid stock.' };
  if (!partial || body.categoryId !== undefined) if (!Number.isInteger(data.category_id) || data.category_id <= 0) return { error: 'Invalid category.' };
  return { data };
}

router.post('/products', async (req, res, next) => {
  try {
    const { data, error } = validateProduct(req.body || {});
    if (error) return res.status(400).json({ error });
    const cols = Object.keys(data);
    const sql = `INSERT INTO products (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
    const result = await query(sql, cols.map((c) => data[c]));
    const [created] = await query('SELECT * FROM products WHERE id = ?', [result.insertId]);
    await audit(req, 'product.create', String(result.insertId), created.sku);
    res.status(201).json(created);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'SKU or slug already exists.' });
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid product ID.' });
    const { data, error } = validateProduct(req.body || {}, true);
    if (error) return res.status(400).json({ error });
    const cols = Object.keys(data);
    if (!cols.length) return res.status(400).json({ error: 'No fields to update.' });
    const sql = `UPDATE products SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`;
    await query(sql, [...cols.map((c) => data[c]), id]);
    const [updated] = await query('SELECT * FROM products WHERE id = ?', [id]);
    if (!updated) return res.status(404).json({ error: 'Product not found.' });
    await audit(req, 'product.update', String(id), cols.join(','));
    res.json(updated);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'SKU or slug already exists.' });
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid product ID.' });
    // Soft delete keeps historical order_items intact
    const result = await query('UPDATE products SET active = 0 WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Product not found.' });
    await audit(req, 'product.hide', String(id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const status = str(req.query.status, 32);
    const params = [];
    let where = '';
    if (status) {
      where = 'WHERE o.status = ?';
      params.push(status);
    }
    const orders = await query(
      `SELECT o.*, (SELECT COUNT(*) FROM order_items i WHERE i.order_id = o.id) AS item_count
       FROM orders o ${where} ORDER BY o.id DESC LIMIT 200`,
      params
    );
    res.json(orders);
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const orders = await query('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
    if (!orders.length) return res.status(404).json({ error: 'Order not found.' });
    const items = await query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [id]);
    res.json({ order: orders[0], items });
  } catch (err) {
    next(err);
  }
});

const VALID_STATUSES = ['pending', 'awaiting_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
// Forward-only within pre-fulfillment states; unpaid Stripe orders cannot be shipped;
// delivered and cancelled are terminal.
const ALLOWED_TRANSITIONS = {
  pending: ['paid', 'processing', 'shipped', 'cancelled'],
  awaiting_payment: ['paid', 'cancelled'],
  paid: ['processing', 'shipped', 'delivered', 'cancelled'],
  processing: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = str(req.body && req.body.status, 32);
    if (!VALID_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status.' });

    const result = await transaction(async (conn) => {
      const [rows] = await conn.execute('SELECT * FROM orders WHERE id = ? FOR UPDATE', [id]);
      if (!rows.length) return { notFound: true };
      const order = rows[0];
      if (order.status === status) return { ok: true, status };
      if (!(ALLOWED_TRANSITIONS[order.status] || []).includes(status)) {
        return { invalid: true, from: order.status };
      }

      // Restock when a previously stock-deducting order is cancelled.
      // Demo mode deducts on checkout; Stripe mode deducts on paid webhook.
      const stockWasDeducted = order.payment_provider === 'demo' || ['paid', 'processing', 'shipped', 'delivered'].includes(order.status);
      if (status === 'cancelled' && stockWasDeducted) {
        const [items] = await conn.execute('SELECT product_id, quantity FROM order_items WHERE order_id = ?', [id]);
        for (const it of items) {
          await conn.execute('UPDATE products SET stock = stock + ? WHERE id = ?', [it.quantity, it.product_id]);
        }
      }
      await conn.execute('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
      return { ok: true, status, orderNo: order.order_no };
    });

    if (result.notFound) return res.status(404).json({ error: 'Order not found.' });
    if (result.invalid) return res.status(409).json({ error: `Cannot change status from ${result.from} to ${status}.` });
    await audit(req, 'order.status', result.orderNo || String(id), status);
    res.json({ ok: true, status });
  } catch (err) {
    next(err);
  }
});

router.get('/subscribers', async (_req, res, next) => {
  try {
    res.json(await query('SELECT id, email, created_at FROM subscribers ORDER BY id DESC LIMIT 500'));
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    res.json(await query('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT ?', [limit]));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
