/**
 * Repeated end-to-end test suite against a running server + real MySQL.
 * Covers customer registration/login, admin product management, checkout,
 * stock integrity, order status updates, newsletter and DB persistence.
 *
 * Usage:
 *   npm start             # in another terminal
 *   node test/e2e.js      # 3 rounds by default
 *   ROUNDS=5 node test/e2e.js
 */
require('dotenv').config();
const assert = require('assert');
const { query } = require('../server/db');

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const ROUNDS = Math.max(1, Number(process.env.ROUNDS) || 3);
const tag = Date.now().toString(36);
let checks = 0;

function ok(cond, label) {
  assert(cond, label);
  checks++;
  console.log(`    ✓ ${label}`);
}

async function req(path, options = {}) {
  const res = await fetch(BASE + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function round(n) {
  const suffix = `${tag}${n}`;
  const email = `user_${suffix}@example.com`;
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const sku = `TEST-${suffix.toUpperCase()}`;
  const slug = `test-product-${suffix}`;
  const usedProducts = [];
  let createdProductId = null;
  let extraProductId = null;
  let createdOrderId = null;

  console.log(`\n[Round ${n}/${ROUNDS}]`);

  try {
    // --- Public catalog & health ---
    let r = await req('/api/health');
    ok(r.status === 200 && r.body.database.ok, 'MySQL health');
    r = await req('/api/config');
    ok(r.status === 200 && r.body.categories.length >= 4, 'config & categories');
    r = await req('/api/categories');
    ok(r.status === 200 && r.body.every((c) => c.product_count >= 1), 'category product counts');

    r = await req('/api/products?sort=price-asc&limit=50');
    ok(r.status === 200 && r.body.items.length >= 10, 'product listing');
    const all = r.body.items;
    ok(all.every((p, i) => i === 0 || all[i - 1].price <= p.price), 'sort price-asc');
    const pDesc = (await req('/api/products?sort=price-desc')).body.items;
    ok(pDesc[0].price >= pDesc[pDesc.length - 1].price, 'sort price-desc');
    const filtered = (await req('/api/products?category=home-living')).body.items;
    ok(filtered.length > 0 && filtered.every((p) => p.category_slug === 'home-living'), 'category filter');
    const searched = (await req('/api/products?q=Mug')).body.items;
    ok(searched.length > 0 && searched.some((p) => p.name.includes('Mug')), 'keyword search');
    const paged = (await req('/api/products?limit=3&page=2')).body;
    ok(paged.items.length === 3 && paged.total > 3 && paged.totalPages > 1, 'pagination');
    ok((await req('/api/products/no-such-product-xyz')).status === 404, 'unknown product 404');

    // --- Customer registration & login ---
    r = await req('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'bad-email', password: 'password123' }) });
    ok(r.status === 400, 'register rejects invalid email');
    r = await req('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: 'Test User', email, password: '123' }) });
    ok(r.status === 400, 'register rejects short password');
    r = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: `User ${n}`, email, password: 'Pass@2026!xyz', phone: '555-0100' }),
    });
    ok(r.status === 201 && r.body.token && r.body.user.email === email, 'customer registration');
    const userToken = r.body.token;
    const userId = r.body.user.id;
    r = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: `Dup ${n}`, email, password: 'Pass@2026!xyz' }),
    });
    ok(r.status === 409, 'register rejects duplicate email');
    r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'wrong-password' }) });
    ok(r.status === 401, 'login rejects wrong password');
    r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'Pass@2026!xyz' }) });
    ok(r.status === 200 && r.body.token, 'customer login');
    r = await req('/api/auth/me', { headers: { Authorization: `Bearer ${userToken}` } });
    ok(r.status === 200 && r.body.user.id === userId, 'GET /api/auth/me');
    ok((await req('/api/auth/me')).status === 401, 'GET /api/auth/me without token 401');
    const [dbUser] = await query('SELECT password_hash FROM customers WHERE id = ?', [userId]);
    ok(dbUser && dbUser.password_hash.startsWith('$2'), 'customer password stored as bcrypt hash');

    // --- Admin login & product management ---
    r = await req('/api/admin/login', { method: 'POST', body: JSON.stringify({ email: adminEmail, password: 'wrong' }) });
    ok(r.status === 401, 'admin login rejects wrong password');
    r = await req('/api/admin/login', { method: 'POST', body: JSON.stringify({ email: adminEmail, password: adminPassword }) });
    ok(r.status === 200 && r.body.token, 'admin login');
    const adminToken = r.body.token;
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };
    ok((await req('/api/admin/products')).status === 401, 'admin API rejects missing token');
    r = await req('/api/admin/overview', { headers: adminHeaders });
    ok(r.status === 200 && typeof r.body.customerCount === 'number', 'admin overview includes customer count');

    const catId = (await req('/api/categories')).body[0].id;
    r = await req('/api/admin/products', {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({
        name: `QA Test Product ${n}`, sku, slug, subtitle: 'Automated test item',
        description: 'Created by e2e test', categoryId: catId, price: 19.99, stock: 7,
        imageUrl: '/assets/mug.svg', badge: 'QA', featured: 0, active: 1,
      }),
    });
    ok(r.status === 201 && r.body.id, 'admin creates product');
    createdProductId = r.body.id;
    r = await req('/api/admin/products', {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ name: 'Dup SKU', sku, slug: `${slug}-dup`, categoryId: catId, price: 1, stock: 1 }),
    });
    ok(r.status === 409, 'admin duplicate SKU rejected');
    r = await req(`/api/products/${slug}`);
    ok(r.status === 200 && r.body.price === 19.99, 'new product visible on storefront');
    r = await req(`/api/admin/products/${createdProductId}`, {
      method: 'PUT', headers: adminHeaders,
      body: JSON.stringify({ price: 23.5, stock: 9, name: `QA Updated ${n}` }),
    });
    ok(r.status === 200 && r.body.price === 23.5 && r.body.stock === 9, 'admin edits product');
    r = await req(`/api/products/${slug}`);
    ok(r.status === 200 && r.body.price === 23.5, 'product edit reflected on storefront');
    r = await req(`/api/admin/products/${createdProductId}`, { method: 'DELETE', headers: adminHeaders });
    ok(r.status === 200, 'admin hides product');
    ok((await req(`/api/products/${slug}`)).status === 404, 'hidden product removed from storefront');

    // --- Checkout as registered customer + stock integrity ---
    const p1 = all[0];
    const p2 = all[1];
    usedProducts.push({ id: p1.id, stock: p1.stock }, { id: p2.id, stock: p2.stock });
    r = await req('/api/orders', {
      method: 'POST', headers: { Authorization: `Bearer ${userToken}` },
      body: JSON.stringify({
        customerName: `User ${n}`, customerEmail: email, country: 'United States',
        city: 'Portland', shippingAddress: '10 QA Ave',
        items: [{ productId: p1.id, quantity: 1 }, { productId: p2.id, quantity: 2 }],
      }),
    });
    ok(r.status === 201 && r.body.order.orderNo, 'checkout as registered customer');
    const orderNo = r.body.order.orderNo;
    const expectedSubtotal = Number(p1.price) * 1 + Number(p2.price) * 2;
    const expectedShipping = expectedSubtotal >= 99 ? 0 : 9.9;
    ok(Math.abs(r.body.order.subtotal - expectedSubtotal) < 0.01, 'server-side subtotal calculation');
    ok(Math.abs(r.body.order.total - (expectedSubtotal + expectedShipping)) < 0.01, 'shipping fee rule');
    const [dbOrder] = await query('SELECT id, customer_id, status FROM orders WHERE order_no = ?', [orderNo]);
    createdOrderId = dbOrder.id;
    ok(dbOrder.customer_id === userId, 'order linked to registered customer in MySQL');
    const [stock1] = await query('SELECT stock FROM products WHERE id = ?', [p1.id]);
    const [stock2] = await query('SELECT stock FROM products WHERE id = ?', [p2.id]);
    ok(stock1.stock === p1.stock - 1 && stock2.stock === p2.stock - 2, 'stock atomically deducted');

    r = await req('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Overstock', customerEmail: 'over@example.com', country: 'Canada',
        city: 'Toronto', shippingAddress: '1 QA St',
        items: [{ productId: p1.id, quantity: p1.stock + 5 }],
      }),
    });
    ok(r.status === 409, 'insufficient stock rejected (409)');
    r = await req(`/api/orders/${orderNo}?email=${encodeURIComponent(email)}`);
    ok(r.status === 200 && r.body.items.length === 2, 'order lookup by number & email');
    ok((await req(`/api/orders/${orderNo}?email=wrong@example.com`)).status === 404, 'order lookup rejects wrong email');
    r = await req('/api/auth/orders', { headers: { Authorization: `Bearer ${userToken}` } });
    ok(r.status === 200 && r.body.some((o) => o.order_no === orderNo && o.items.length === 2), 'customer order history');

    r = await req(`/api/admin/orders/${createdOrderId}`, { headers: adminHeaders });
    ok(r.status === 200 && r.body.items.length === 2, 'admin order detail');
    r = await req(`/api/admin/orders/${createdOrderId}/status`, {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'shipped' }),
    });
    ok(r.status === 200, 'admin updates order status');
    r = await req(`/api/orders/${orderNo}?email=${encodeURIComponent(email)}`);
    ok(r.body.order.status === 'shipped', 'status change visible to customer');

    // --- Newsletter ---
    r = await req('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
    ok(r.status === 201, 'newsletter subscribe');
    r = await req('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
    ok(r.status === 201, 'newsletter duplicate is idempotent');

    // --- Concurrent stock race (transaction integrity) ---
    r = await req('/api/admin/products', {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({
        name: `QA Race Item ${n}`, sku: `RACE-${suffix}`, slug: `race-${suffix}`,
        categoryId: catId, price: 12, stock: 1, active: 1,
      }),
    });
    ok(r.status === 201, 'admin creates low-stock item');
    extraProductId = r.body.id;
    const raceBody = (who) => JSON.stringify({
      customerName: who, customerEmail: `${who.toLowerCase()}@example.com`, country: 'USA',
      city: 'Boston', shippingAddress: '1 Race St', items: [{ productId: extraProductId, quantity: 1 }],
    });
    const [a, b] = await Promise.all([
      req('/api/orders', { method: 'POST', body: raceBody('RacerA') }),
      req('/api/orders', { method: 'POST', body: raceBody('RacerB') }),
    ]);
    const statuses = [a.status, b.status].sort();
    ok(statuses[0] === 201 && statuses[1] === 409, 'parallel orders: exactly one succeeds');
    const winner = a.status === 201 ? a.body.order.orderNo : b.body.order.orderNo;
    const [raceOrder] = await query('SELECT id FROM orders WHERE order_no = ?', [winner]);
    if (raceOrder) await query('DELETE FROM orders WHERE id = ?', [raceOrder.id]);
  } finally {
    // Cleanup so repeated rounds always start from clean demo data
    if (createdOrderId) await query('DELETE FROM orders WHERE id = ?', [createdOrderId]);
    if (createdProductId) await query('DELETE FROM products WHERE id = ?', [createdProductId]);
    if (extraProductId) await query('DELETE FROM products WHERE id = ?', [extraProductId]);
    for (const p of usedProducts) await query('UPDATE products SET stock = ? WHERE id = ?', [p.stock, p.id]);
    await query('DELETE FROM customers WHERE email = ?', [email]);
    await query('DELETE FROM subscribers WHERE email = ?', [email]);
  }
}

async function main() {
  console.log(`Running ${ROUNDS} E2E round(s) against ${BASE}`);
  for (let n = 1; n <= ROUNDS; n++) await round(n);
  console.log(`\n✅ All ${ROUNDS} round(s) passed — ${checks} assertions total.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('\n❌ E2E failed:', err.message);
  process.exit(1);
});
