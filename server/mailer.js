/**
 * Optional transactional email via SMTP (nodemailer).
 * If SMTP_HOST is not configured, sending is a no-op so local/demo installs work offline.
 */
const nodemailer = require('nodemailer');
const { logEvent } = require('./security');

const HOST = process.env.SMTP_HOST || '';
const PORT = Number(process.env.SMTP_PORT) || 587;
const USER = process.env.SMTP_USER || '';
const PASS = process.env.SMTP_PASS || '';
const FROM = process.env.SMTP_FROM || USER || 'no-reply@example.com';
const STORE_NAME = process.env.STORE_NAME || 'NORTHWIND GOODS';
const APP_URL = (process.env.APP_URL || '').replace(/\/$/, '');

let transporter = null;
if (HOST) {
  transporter = nodemailer.createTransport({
    host: HOST,
    port: PORT,
    secure: PORT === 465,
    auth: USER ? { user: USER, pass: PASS } : undefined,
    connectionTimeout: 10000,
  });
}

const money = (n, currency = 'USD') => `${Number(n).toFixed(2)} ${currency}`;

async function sendMail(to, subject, text, html) {
  if (!transporter || !to) return false;
  try {
    await transporter.sendMail({ from: FROM, to, subject, text, html });
    logEvent('mail', `sent "${subject}" to ${to}`);
    return true;
  } catch (err) {
    logEvent('error', `mail failed to ${to}: ${err.message}`);
    return false;
  }
}

async function sendOrderConfirmation(order, items = []) {
  const lines = items
    .map((i) => `${i.product_name} × ${i.quantity} — ${money(i.line_total, order.currency)}`)
    .join('\n');
  const trackUrl = `${APP_URL}/?order=${encodeURIComponent(order.order_no)}&email=${encodeURIComponent(order.customer_email)}`;
  return sendMail(
    order.customer_email,
    `Order ${order.order_no} confirmed — ${STORE_NAME}`,
    `Hi ${order.customer_name},\n\nThank you for your order.\n\nOrder: ${order.order_no}\n${lines}\nSubtotal: ${money(order.subtotal, order.currency)}\nShipping: ${money(order.shipping_fee, order.currency)}\nTotal: ${money(order.total, order.currency)}\n\nTrack your order: ${trackUrl}\n\n${STORE_NAME}`
  );
}

async function sendPasswordReset(email, token) {
  const link = `${APP_URL}/?reset=${encodeURIComponent(token)}`;
  return sendMail(
    email,
    `Reset your ${STORE_NAME} password`,
    `We received a request to reset your password.\n\nOpen this link within 30 minutes:\n${link}\n\nIf you did not request this, you can ignore this email.`
  );
}

module.exports = { sendMail, sendOrderConfirmation, sendPasswordReset, isConfigured: () => Boolean(transporter) };
