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

async function initialize() {
    await sequelize.authenticate().then(() => {
        console.log('Connection has been established successfully.');
    }).catch((error) => {
        console.error('Unable to connect to the database:', error);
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

module.exports = { initialize, close, check };