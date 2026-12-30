require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'store_app',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'overseas_store',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_LIMIT) || 10,
  queueLimit: 0,
  decimalNumbers: true,
  allowPublicKeyRetrieval: true,
  charset: 'utf8mb4',
  timezone: '+00:00',
});

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function checkConnection() {
  try {
    const [rows] = await pool.query('SELECT 1 AS ok, DATABASE() AS db, VERSION() AS version');
    return { ok: true, db: rows[0].db, version: rows[0].version };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = { pool, query, transaction, checkConnection };
