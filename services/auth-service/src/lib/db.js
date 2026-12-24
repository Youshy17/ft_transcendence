'use strict';

const { Sequelize } = require('sequelize');
const fs = require('fs');
const path = require('path');

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
});

// Connects to the database and runs the migrations that were not applied yet.
async function initialize() {
  await sequelize.authenticate();

  await sequelize.transaction(async (transaction) => {
    const options = { transaction };
    await sequelize.query('SELECT pg_advisory_xact_lock(1764603001)', options);
    await sequelize.query('CREATE TABLE IF NOT EXISTS auth.schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())', options);
    for (const version of ['001-accounts', '002-user-role-events', '003-email-verification']) {
      const [rows] = await sequelize.query('SELECT version FROM auth.schema_migrations WHERE version = $1', { ...options, bind: [version] });
      if (!rows.length) {
        const sql = fs.readFileSync(path.join(__dirname, '../../migrations/', version + '.sql'), 'utf8');
        await sequelize.query(sql, options);
        await sequelize.query('INSERT INTO auth.schema_migrations(version) VALUES ($1)', { ...options, bind: [version] });
      }
    }
  });
}

// Tells if the database is "up" or "down".
async function check() {
  try {
    await sequelize.authenticate();
    return 'up';
  } catch (_error) {
    return 'down';
  }
}

module.exports = { sequelize, initialize, check };
