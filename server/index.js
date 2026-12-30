require('dotenv').config();
const fs = require('fs');
const https = require('https');
const path = require('path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const { checkConnection, pool } = require('./db');
const storeRoutes = require('./routes/store');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const webhookRoutes = require('./webhook');
const {
  IS_PROD,
  FORCE_HTTPS,
  validateEnv,
  securityHeaders,
  forceHttps,
  accessLogger,
  logEvent,
} = require('./security');
const { MODE: PAYMENT_MODE } = require('./payment');

validateEnv();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

app.disable('x-powered-by');
// Trust the single reverse proxy (Caddy / Nginx / cloud load balancer) for X-Forwarded-Proto and client IP.
app.set('trust proxy', 1);

app.use(forceHttps);
app.use(securityHeaders());
app.use(compression());
app.use(cookieParser());
app.use(accessLogger());
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : false,
  credentials: true,
}));
app.use(express.json({ limit: '128kb' }));

// Stripe webhook needs the raw body for signature verification; mount before JSON parsing.
app.use('/api/webhooks', webhookRoutes);

const staticOptions = {
  extensions: ['html'],
  setHeaders(res, filePath) {
    if (filePath.includes(path.join('assets'))) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (filePath.endsWith('.css') || filePath.endsWith('.js')) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
};
app.use(express.static(PUBLIC_DIR, staticOptions));

app.use('/api', storeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${APP_URL}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (_req, res, next) => {
  try {
    const { query } = require('./db');
    const products = await query('SELECT slug, updated_at FROM products WHERE active = 1 ORDER BY id');
    const urls = ['/', '/privacy', '/terms', ...products.map((p) => `/?product=${encodeURIComponent(p.slug)}`)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
      + urls.map((u) => `  <url><loc>${APP_URL}${u}</loc></url>`).join('\n')
      + '\n</urlset>\n';
    res.type('application/xml').send(xml);
  } catch (err) {
    next(err);
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('/privacy', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'privacy.html')));
app.get('/terms', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'terms.html')));
app.get('*', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  logEvent('error', `${_req.method} ${_req.originalUrl} ${status}: ${err.stack || err.message}`);
  res.status(status).json({ error: status >= 500 ? 'Internal server error.' : err.message });
});

function start() {
  checkConnection().then((db) => {
    if (!db.ok) {
      console.error('[server] MySQL connection failed:', db.error);
      console.error('[server] Run schema.sql and check DB_* in .env');
      process.exit(1);
    }
    console.log(`[server] MySQL connected: ${db.db} (${db.version})`);
    console.log(`[server] Payment mode: ${PAYMENT_MODE}, HTTPS enforcement: ${FORCE_HTTPS ? 'on' : 'off'}`);

    const keyPath = process.env.SSL_KEY;
    const certPath = process.env.SSL_CERT;
    let server;
    if (keyPath && certPath) {
      server = https.createServer(
        { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
        app
      );
      server.listen(PORT, () => console.log(`[server] HTTPS store running at https://localhost:${PORT}`));
    } else {
      server = app.listen(PORT, () => {
        console.log(`[server] Store running at ${APP_URL}`);
        if (IS_PROD && !FORCE_HTTPS) console.warn('[server] WARNING: production without TLS termination is insecure.');
      });
    }

    const shutdown = () => {
      const force = setTimeout(() => process.exit(1), 8000);
      server.close(() => pool.end().then(() => { clearTimeout(force); process.exit(0); }));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });
}

if (require.main === module) start();

module.exports = app;
