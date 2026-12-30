/**
 * Initialize MySQL schema, seed data and admin account.
 * Requires a MySQL account with CREATE DATABASE / CREATE USER privileges (e.g. root).
 *
 * Usage:
 *   mysql -u root -p < schema.sql
 *   npm run init-db            (creates/updates the admin account from .env)
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function main() {
  const applySchema = process.argv.includes('--full');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_ADMIN_USER || 'root',
    password: process.env.DB_ADMIN_PASSWORD || '',
    allowPublicKeyRetrieval: true,
    multipleStatements: true,
  });

  try {
    if (applySchema) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
      await conn.query(sql);
      console.log('[init-db] schema.sql applied');
    }

    await conn.query(`USE \`${(process.env.DB_NAME || 'overseas_store').replace(/[^a-zA-Z0-9_]/g, '')}\``);
    const email = process.env.ADMIN_EMAIL || 'admin@example.com';
    const password = process.env.ADMIN_PASSWORD || 'Admin@2026Store';
    const hash = await bcrypt.hash(password, 12);
    await conn.execute(
      'INSERT INTO admins (email, password_hash) VALUES (?, ?) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)',
      [email, hash]
    );
    console.log(`[init-db] admin ready: ${email}`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('[init-db] failed:', err.message);
  process.exit(1);
});
