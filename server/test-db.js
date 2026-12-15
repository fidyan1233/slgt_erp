
require('dotenv').config();

const { pool } = require('./db.pg');

async function testConnection() {
  try {
    const result = await pool.query(`
      SELECT
        current_database() AS database,
        NOW() AS server_time
    `);

    console.log('✅ PostgreSQL Connected Successfully!');
    console.log('Database:', result.rows[0].database);
    console.log('Server Time:', result.rows[0].server_time);
  } catch (error) {
    console.error('❌ PostgreSQL Connection Failed!');
    console.error(error.message);
  } finally {
    await pool.end();
  }
}

testConnection();