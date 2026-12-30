require('dotenv').config();
const assert = require('assert');
const app = require('../server/index');
const { query } = require('../server/db');

async function main() {
  const server = app.listen(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const req = async (path, options = {}) => {
    const res = await fetch(base + path, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  };

  let createdOrderId = null;
  let restored = null;
  try {
    const health = await req('/api/health');
    assert.strictEqual(health.status, 200, 'MySQL health check');
    console.log('✓ /api/health', health.body.database);

    const config = await req('/api/config');
    assert(config.body.categories.length >= 4, 'categories');
    console.log('✓ /api/config', config.body.storeName, config.body.categories.length, 'categories');

    const list = await req('/api/products?sort=price-asc');
    assert(list.body.items.length >= 10, 'products seeded');
    const product = list.body.items[0];
    console.log('✓ /api/products', list.body.total, 'items');

    const detail = await req(`/api/products/${product.slug}`);
    assert.strictEqual(detail.status, 200, 'product detail');
    console.log('✓ /api/products/:slug', detail.body.name);

    const email = `smoke_${Date.now()}@example.com`;
    const order = await req('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Smoke Test', customerEmail: email, country: 'United States',
        city: 'Seattle', shippingAddress: '100 Test St',
        items: [{ productId: product.id, quantity: 1 }],
      }),
    });
    assert.strictEqual(order.status, 201, 'create order: ' + JSON.stringify(order.body));
    console.log('✓ POST /api/orders', order.body.order.orderNo, 'total', order.body.order.total);

    const lookup = await req(`/api/orders/${order.body.order.orderNo}?email=${encodeURIComponent(email)}`);
    assert.strictEqual(lookup.status, 200, 'order lookup');
    assert.strictEqual(lookup.body.items.length, 1);
    createdOrderId = lookup.body.order.id;
    restored = { id: product.id, stock: product.stock };
    console.log('✓ GET /api/orders/:orderNo', lookup.body.order.status);

    const login = await req('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
    });
    assert.strictEqual(login.status, 200, 'admin login: ' + JSON.stringify(login.body));
    const auth = { Authorization: `Bearer ${login.body.token}` };
    console.log('✓ POST /api/admin/login');

    const ov = await req('/api/admin/overview', { headers: auth });
    assert.strictEqual(ov.status, 200, 'admin overview');
    console.log('✓ GET /api/admin/overview', 'orders:', ov.body.orderCount, 'revenue:', ov.body.revenue);

    const subs = await req('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
    assert.strictEqual(subs.status, 201, 'newsletter');
    console.log('✓ POST /api/newsletter');

    console.log('\nAll smoke tests passed.');
  } finally {
    // Clean up test records so demo data stays tidy
    if (createdOrderId) await query('DELETE FROM orders WHERE id = ?', [createdOrderId]);
    if (restored) await query('UPDATE products SET stock = ? WHERE id = ?', [restored.stock, restored.id]);
    await query('DELETE FROM subscribers WHERE email LIKE ?', ['smoke_%@example.com']);
    server.close();
    process.exit(0);
  }
}

main().catch((err) => { console.error('✗ smoke test failed:', err.message); process.exit(1); });
