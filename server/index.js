require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { checkConnection, pool } = require('./db');
const storeRoutes = require('./routes/store');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '128kb' }));
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));

app.use('/api', storeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin.html')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[server]', err);
  res.status(status).json({ error: status >= 500 ? 'Internal server error.' : err.message });
});

if (require.main === module) {
  checkConnection().then((db) => {
    if (!db.ok) {
      console.error('[server] MySQL connection failed:', db.error);
      console.error('[server] Run schema.sql and check DB_* in .env');
      process.exit(1);
    }
    console.log(`[server] MySQL connected: ${db.db} (${db.version})`);
    const server = app.listen(PORT, () => {
      console.log(`[server] Store running at http://localhost:${PORT}`);
      console.log(`[server] Admin panel at http://localhost:${PORT}/admin`);
    });
    const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });
}

module.exports = app;
