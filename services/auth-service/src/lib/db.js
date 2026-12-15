'use strict';

const { Sequelize } = require('sequelize');

// Sequelize is the ORM: it turns model operations into SQL and turns returned
// database rows into JavaScript objects.
const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
});

async function initialize() {
  await sequelize.authenticate();

  // Development bootstrap: create/update the model tables at startup.
  // In production, replace this with explicit Sequelize migrations.
  await sequelize.sync();

  // Accounts made before the roles became admin | player | organizer had 'user' or 'moderator':
  // they become players. sync() does not change an existing column default, so set it here too.
  await sequelize.query(`ALTER TABLE auth.users ALTER COLUMN role SET DEFAULT 'player'`);
  await sequelize.query(`UPDATE auth.users SET role = 'player' WHERE role NOT IN ('admin', 'player', 'organizer')`);
}

async function check() {
  try {
    await sequelize.authenticate();
    return 'up';
  } catch (_error) {
    return 'down';
  }
}

module.exports = { sequelize, initialize, check };