'use strict';

const { Sequelize } = require('sequelize');
const fs = require('fs');
const path = require('path');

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

async function initialize() {
  await sequelize.authenticate();

  await sequelize.transaction(async (transaction) => {
    const options = { transaction };
    await sequelize.query('SELECT pg_advisory_xact_lock(1764603002)', options);
    await sequelize.query(
      'CREATE TABLE IF NOT EXISTS matches.schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
      options,
    );

    const version = '001-match-domain';
    const [rows] = await sequelize.query(
      'SELECT version FROM matches.schema_migrations WHERE version = $1',
      { ...options, bind: [version] },
    );
    if (!rows.length) {
      const sql = fs.readFileSync(path.join(__dirname, '../../migrations/', version + '.sql'), 'utf8');
      await sequelize.query(sql, options);
      await sequelize.query(
        'INSERT INTO matches.schema_migrations(version) VALUES ($1)',
        { ...options, bind: [version] },
      );
    }
  });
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