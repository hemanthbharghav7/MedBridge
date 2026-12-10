import './env.js';
import mysql from 'mysql2/promise';

/**
 * Shared MySQL connection pool configured from environment variables.
 * Never hardcodes credentials; DB_PASSWORD comes from server/.env.
 */
const dbHost = process.env.DB_HOST || 'localhost';
const isLocalDb = dbHost === 'localhost' || dbHost === '127.0.0.1';
const useSsl = process.env.DB_SSL === 'true' || (!isLocalDb && process.env.DB_SSL !== 'false');

const pool = mysql.createPool({
  host: dbHost,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'medbridge',
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  allowPublicKeyRetrieval:
    process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' ||
    (isLocalDb && process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false'),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  dateStrings: ['DATE'],
});

/**
 * Tests database connectivity without throwing so /api/health can report status
 * cleanly even before local MySQL credentials are configured.
 */
export async function testDbConnection() {
  try {
    const connection = await pool.getConnection();
    try {
      await connection.ping();
      return { connected: true, message: 'MySQL connection healthy.' };
    } finally {
      connection.release();
    }
  } catch (error) {
    return {
      connected: false,
      message: error?.code
        ? `MySQL unavailable (${error.code}): ${error.message}`
        : 'MySQL connection unavailable.',
    };
  }
}

/**
 * Executes an async callback inside a MySQL transaction.
 * Automatically commits on resolve and rolls back on throw.
 */
export async function withTransaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback failure so original error propagates
    }
    throw error;
  } finally {
    connection.release();
  }
}

export default pool;
