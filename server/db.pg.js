
const { Pool } = require('pg');

// Supabase PostgreSQL connection
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL server/.env file mein missing hai');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

// Database connection errors
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error:', err);
});

// Simple query helper
const query = (text, params = []) => {
  return pool.query(text, params);
};

// Transaction helper
async function withTransaction(callback) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const result = await callback(client);

    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// PART-0001 format
const PART_ID = (alias = 'p') =>
  `'PART-' || LPAD(${alias}.id::text, 4, '0')`;

// Date helper
function toDate(value) {
  if (!value) {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');

    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  return value;
}

module.exports = {
  pool,
  query,
  withTransaction,
  PART_ID,
  toDate,
};