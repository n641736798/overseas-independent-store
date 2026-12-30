/**
 * Initialize MySQL schema, seed data, idempotent migrations and admin account.
 * Requires a MySQL account with CREATE DATABASE / CREATE USER privileges (e.g. root).
 *
 * Usage:
 *   mysql -u root -p < schema.sql
 *   npm run init-db            (creates/updates the admin account from .env)
 *   npm run init-db -- --full  (also applies schema.sql)
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function hasColumn(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].n > 0;
}

async function hasConstraint(conn, table, name) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    [table, name]
  );
  return rows[0].n > 0;
}

async function migrate(conn) {
  await conn.query(`CREATE TABLE IF NOT EXISTS customers (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(40) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  if (!(await hasColumn(conn, 'orders', 'customer_id'))) {
    await conn.query('ALTER TABLE orders ADD COLUMN customer_id INT UNSIGNED NULL AFTER order_no');
    await conn.query('CREATE INDEX idx_orders_customer ON orders (customer_id)');
    console.log('[init-db] added orders.customer_id');
  }
  if (!(await hasConstraint(conn, 'orders', 'fk_orders_customer'))) {
    await conn.query('ALTER TABLE orders ADD CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL');
  }
  if (!(await hasColumn(conn, 'orders', 'payment_provider'))) {
    await conn.query("ALTER TABLE orders ADD COLUMN payment_provider VARCHAR(32) NOT NULL DEFAULT 'demo'");
    console.log('[init-db] added orders.payment_provider');
  }
  if (!(await hasColumn(conn, 'orders', 'payment_ref'))) {
    await conn.query("ALTER TABLE orders ADD COLUMN payment_ref VARCHAR(128) NOT NULL DEFAULT ''");
    console.log('[init-db] added orders.payment_ref');
  }

  const [statusRows] = await conn.query(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'status'`
  );
  if (statusRows.length && !statusRows[0].COLUMN_TYPE.includes('awaiting_payment')) {
    await conn.query(
      "ALTER TABLE orders MODIFY COLUMN status ENUM('pending','awaiting_payment','paid','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending'"
    );
    console.log('[init-db] expanded orders.status enum');
  }

  await conn.query(`CREATE TABLE IF NOT EXISTS password_resets (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    customer_id INT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_password_resets_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    INDEX idx_password_resets_expiry (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  await conn.query(`CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    admin_id INT UNSIGNED NULL,
    action VARCHAR(64) NOT NULL,
    target VARCHAR(128) NOT NULL DEFAULT '',
    detail VARCHAR(500) NOT NULL DEFAULT '',
    ip VARCHAR(64) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
}

async function main() {
  const applySchema = process.argv.includes('--full');
  const adminOnly = process.argv.includes('--admin-only');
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
    if (!adminOnly) await migrate(conn);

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
