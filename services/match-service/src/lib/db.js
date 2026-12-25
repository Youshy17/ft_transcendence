'use strict';

const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  define: {
    schema: 'matches',
  },
});

// Connects to the database and creates the schema, the tables, the columns and the indexes that are missing.
async function initialize() {
  await sequelize.authenticate();
  require('../models');

  await sequelize.transaction(async (transaction) => {
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtext('match-service-schema'))", { transaction });
    const [rows] = await sequelize.query("SELECT 1 FROM pg_namespace WHERE nspname = 'matches'", { transaction });
    if (rows.length === 0) {
      await sequelize.query('CREATE SCHEMA matches', { transaction });
    }
  });
  await sequelize.sync();

  await sequelize.query(
    'ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS half_duration_minutes INTEGER NOT NULL DEFAULT 45',
  );
  // seq keeps the outbox in the order the rows were written (created_at can tie within a transaction)
  await sequelize.query('ALTER TABLE matches.outbox ADD COLUMN IF NOT EXISTS seq BIGSERIAL');
  await sequelize.query('DROP INDEX IF EXISTS matches.outbox_unpublished_idx');
  await sequelize.query(
    'CREATE INDEX IF NOT EXISTS outbox_unpublished_seq_idx ON matches.outbox (seq) WHERE published_at IS NULL',
  );
  // corrections of a finished match
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS awarded BOOLEAN NOT NULL DEFAULT false');
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMPTZ');
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS corrected_by_id UUID');
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS correction_reason VARCHAR(500)');
}

// Closes the database connections.
async function close() {
  await sequelize.close();
}

// Tells if the database is "up" or "down".
async function check() {
  try {
    await sequelize.authenticate();
    return 'up';
  } catch (error) {
    return 'down';
  }
}

module.exports = { sequelize, initialize, close, check };
