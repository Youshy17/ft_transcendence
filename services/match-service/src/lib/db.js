'use strict';
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

async function check() {
  try {
    await pool.query('SELECT 1');
    return 'up';
  } catch (_err) {
    return 'down';
  }
}

module.exports = { pool, check };