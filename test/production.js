/**
 * Production-readiness tests: security headers, cookie sessions, password reset,
 * order cancellation restock + state machine, audit logs, legal/SEO routes,
 * env validation, HTTPS direct TLS and HTTP->HTTPS redirection.
 *
 * Requires the main server on TEST_BASE_URL (default http://127.0.0.1:3000).
 * Usage: node test/production.js
 */
require('dotenv').config();
const assert = require('assert');
const http = require('http');
const https = require('https');
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const { query, pool } = require('../server/db');

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const ROOT = path.join(__dirname, '..');
let checks = 0;
const ok = (cond, label) => { assert(cond, label); checks++; console.log(`    ✓ ${label}`); };

async function req(urlPath, options = {}) {
  const res = await fetch(urlPath.startsWith('http') ? urlPath : BASE + urlPath, {
    redirect: 'manual',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const text = await res.text();
  let body = {};
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, headers: res.headers };
}

function requestRaw(port, secure, headers = {}, urlPath = '/api/health') {
  return new Promise((resolve, reject) => {
    const mod = secure ? https : http;
    const r = mod.request({ host: '127.0.0.1', port, path: urlPath, method: 'GET',
      headers, rejectUnauthorized: false }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    r.on('error', reject);
    r.end();
  });
}

async function waitForServer(port, secure, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await requestRaw(port, secure, secure ? {} : { 'x-forwarded-proto': 'https' });
      if (r.status === 200) return;
    } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`server on port ${port} did not become ready`);
}

function startChild(env) {
  return spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
}

async function stopChild(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise((r) => child.once('exit', r)),
    new Promise((r) => setTimeout(() => { child.kill('SIGKILL'); r(); }, 3000)),
  ]);
}

async function run() {
  const tag = Date.now().toString(36);
  const email = `prod_${tag}@example.com`;
  const sku = `PROD-${tag.toUpperCase()}`;
  let customerId = null;
  let productId = null;
  let orderId = null;

  try {
    console.log('\n[Security headers & SEO routes]');
    let r = await req('/api/config');
    ok(r.status === 200, 'config reachable');
    ok(r.headers.get('x-powered-by') === null, 'X-Powered-By removed');
    ok((r.headers.get('content-security-policy') || '').includes("script-src 'self'"), 'CSP restricts scripts');
    ok(r.headers.get('x-content-type-options') === 'nosniff', 'nosniff header');
    ok(r.headers.get('referrer-policy') === 'strict-origin-when-cross-origin', 'Referrer-Policy header');
    ok((r.headers.get('strict-transport-security') || '') === '', 'HSTS off in local HTTP dev mode');
    ok((await req('/robots.txt')).body.includes('Disallow: /admin'), 'robots.txt blocks admin');
    ok((await req('/sitemap.xml')).body.includes('<urlset'), 'sitemap.xml valid');
    ok((await req('/privacy')).status === 200, 'privacy page');
    ok((await req('/terms')).status === 200, 'terms page');

    console.log('\n[Customer cookie session & password reset]');
    r = await req('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ name: 'Prod Tester', email, password: 'Initial@1234' }),
    });
    ok(r.status === 201, 'register succeeds');
    customerId = r.body.user.id;
    const setCookie = r.headers.get('set-cookie') || '';
    ok(setCookie.includes('nw_customer=') && setCookie.includes('HttpOnly') && setCookie.includes('SameSite=Lax'),
      'HttpOnly SameSite=Lax session cookie issued');
    const cookie = setCookie.split(';')[0];
    r = await req('/api/auth/me', { headers: { Authorization: '', Cookie: cookie } });
    ok(r.status === 200 && r.body.user.email === email, 'cookie authenticates /me without Bearer');
    r = await req('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
    ok(r.status === 200 && typeof r.body.devToken === 'string', 'password reset token issued (dev mode)');
    const resetToken = r.body.devToken;
    r = await req('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: resetToken, password: 'Updated@5678' }) });
    ok(r.status === 200, 'password reset applied');
    r = await req('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token: resetToken, password: 'Again@9012' }) });
    ok(r.status === 400, 'reset token cannot be reused');
    r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'Initial@1234' }) });
    ok(r.status === 401, 'old password rejected');
    r = await req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'Updated@5678' }) });
    ok(r.status === 200, 'new password works');

    console.log('\n[Admin state machine, restock on cancel & audit log]');
    const adminLogin = await req('/api/admin/login', {
      method: 'POST', body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }),
    });
    ok(adminLogin.status === 200, 'admin login');
    const auth = { Authorization: 'Bearer ' + adminLogin.body.token };
    const cat = (await req('/api/categories')).body[0];
    r = await req('/api/admin/products', {
      method: 'POST', headers: auth,
      body: JSON.stringify({ name: 'Prod QA Item', sku, slug: `prod-qa-${tag}`, subtitle: 'x', description: 'y',
        categoryId: cat.id, price: 12, stock: 5, imageUrl: '/assets/mug.svg', featured: 0, active: 1 }),
    });
    ok(r.status === 201, 'admin creates test product');
    productId = r.body.id;
    r = await req('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ customerName: 'Prod Tester', customerEmail: email, shippingAddress: '1 Test St',
        city: 'Testville', country: 'United States', items: [{ productId, quantity: 2 }] }),
    });
    ok(r.status === 201, 'checkout created order');
    const orderNo = r.body.order.orderNo;
    const detail = await query('SELECT id FROM orders WHERE order_no = ?', [orderNo]);
    orderId = detail[0].id;
    let stock = (await query('SELECT stock FROM products WHERE id = ?', [productId]))[0].stock;
    ok(stock === 3, 'stock deducted to 3');
    r = await req(`/api/admin/orders/${orderId}/status`, { method: 'PATCH', headers: auth, body: JSON.stringify({ status: 'cancelled' }) });
    ok(r.status === 200, 'cancel order succeeds');
    stock = (await query('SELECT stock FROM products WHERE id = ?', [productId]))[0].stock;
    ok(stock === 5, 'cancelling order restores stock');
    r = await req(`/api/admin/orders/${orderId}/status`, { method: 'PATCH', headers: auth, body: JSON.stringify({ status: 'shipped' }) });
    ok(r.status === 409, 'cancelled is terminal (409)');
    r = await req('/api/admin/audit-logs', { headers: auth });
    ok(r.status === 200 && r.body.some((a) => a.action === 'order.status'), 'admin audit log recorded');

    console.log('\n[Production env validation, HTTP->HTTPS redirect & direct TLS]');
    const weak = spawnSync(process.execPath, ['-e', "require('./server/security').validateEnv()"], {
      cwd: ROOT,
      env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'dev-only-change-this-secret',
        DB_PASSWORD: 'strong', ADMIN_PASSWORD: 'strong', APP_URL: 'https://shop.example.com' },
      encoding: 'utf8',
    });
    ok(weak.status !== 0, 'production rejects weak JWT_SECRET');

    const redirectChild = startChild({ PORT: '3444', FORCE_HTTPS: '1', APP_URL: 'https://localhost:3444' });
    try {
      await waitForServer(3444, false);
      const res = await requestRaw(3444, false, { 'x-forwarded-proto': 'http' }, '/api/config');
      ok(res.status === 308 && (res.headers.location || '').startsWith('https://'), 'HTTP redirects 308 to HTTPS');
      const proxied = await requestRaw(3444, false, { 'x-forwarded-proto': 'https' }, '/api/config');
      ok((proxied.headers['strict-transport-security'] || '').includes('max-age=31536000'), 'HSTS emitted behind HTTPS proxy');
    } finally { await stopChild(redirectChild); }

    const limitChild = startChild({ PORT: '3445', RATE_LIMIT_ENFORCE: '1', RATE_LIMIT_AUTH: '2' });
    try {
      await waitForServer(3445, false);
      let third = null;
      for (let i = 0; i < 3; i++) {
        third = await req('http://127.0.0.1:3445/api/auth/login', {
          method: 'POST', body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong' }),
        });
      }
      ok(third.status === 429, 'rate limiting returns 429 after threshold');
    } finally { await stopChild(limitChild); }

    const tlsChild = startChild({ PORT: '3443', SSL_KEY: './certs/dev-key.pem',
      SSL_CERT: './certs/dev-cert.pem', FORCE_HTTPS: '1', APP_URL: 'https://localhost:3443' });
    try {
      await waitForServer(3443, true);
      const res = await requestRaw(3443, true);
      ok(res.status === 200, 'Node direct HTTPS/TLS serves requests');
      const hsts = await new Promise((resolve, reject) => {
        https.get({ host: '127.0.0.1', port: 3443, path: '/api/config', rejectUnauthorized: false }, (res2) => {
          res2.resume(); res2.on('end', () => resolve(res2.headers['strict-transport-security'] || ''));
        }).on('error', reject);
      });
      ok(hsts.includes('max-age=31536000'), 'TLS response carries HSTS');
    } finally { await stopChild(tlsChild); }
  } finally {
    if (orderId) await query('DELETE FROM orders WHERE id = ?', [orderId]).catch(() => {});
    if (productId) await query('DELETE FROM products WHERE id = ?', [productId]).catch(() => {});
    if (customerId) await query('DELETE FROM customers WHERE id = ?', [customerId]).catch(() => {});
    await query('DELETE FROM admin_audit_logs WHERE target LIKE ?', [`%${tag}%`]).catch(() => {});
    await pool.end();
  }
  console.log(`\n✅ All ${checks} production-readiness checks passed.`);
}

run().catch((err) => { console.error('\n❌ Production test failed:', err.message); process.exitCode = 1; });
