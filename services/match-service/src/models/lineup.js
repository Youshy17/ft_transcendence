
'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

const Lineup = sequelize.define('Lineup', {
  matchId: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
  },

  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
  },

  teamId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  role: {
    type: DataTypes.ENUM('starter', 'bench'),
    allowNull: false,
  },

}, {
  tableName: 'lineups',
  schema: 'matches',
  timestamps: true,
  createdAt: true,
  updatedAt: false,
  underscored: true,
});

module.exports = { sequelize, Lineup };
