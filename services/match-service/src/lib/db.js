'use strict';

const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  pool:{
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000
  },
  define:{
    schema: 'matches',
  
  },
});

// Creates the schema and every table on startup, so a fresh `make reset` works.
// sync() only creates MISSING tables: it never drops or changes existing ones.
// Safe to run on every start, and with several replicas (advisory lock).
async function initialize() {
  await sequelize.authenticate();
  require('../models'); // registers every model on this sequelize instance

  await sequelize.transaction(async (transaction) => {
    await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(\'match-service-schema\'))', { transaction });
  });

  await sequelize.sync();

  // Upgrades for databases created by an older version (sync does not add columns).
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS half_duration_minutes INTEGER NOT NULL DEFAULT 45');
  // seq keeps the outbox in the order the rows were written (created_at can tie within a transaction)
  await sequelize.query('ALTER TABLE matches.outbox ADD COLUMN IF NOT EXISTS seq BIGSERIAL');
  await sequelize.query('DROP INDEX IF EXISTS matches.outbox_unpublished_idx');
  await sequelize.query('CREATE INDEX IF NOT EXISTS outbox_unpublished_seq_idx ON matches.outbox (seq) WHERE published_at IS NULL');
  // corrections of a finished match
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS awarded BOOLEAN NOT NULL DEFAULT false');
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMPTZ');
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS corrected_by_id UUID');
  await sequelize.query('ALTER TABLE matches.matches ADD COLUMN IF NOT EXISTS correction_reason VARCHAR(500)');
}

async function close() {
  await sequelize.close();
}

async function check(){
 
  try{
    await sequelize.authenticate();
    return 'up';
  }
  catch(error){
    return 'down';
  }
}

module.exports = { sequelize, initialize, close, check };