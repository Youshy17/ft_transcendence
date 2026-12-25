'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

const OutboxMessage = sequelize.define('OutboxMessage', {
  id: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
  },

  routingKey: {
    type: DataTypes.TEXT,
    allowNull: false,
  },

  payload: {
    type: DataTypes.JSONB,
    allowNull: false,
  },

  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },

  publishedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

}, {
  tableName: 'outbox',
  schema: 'matches',
  timestamps: true,
  createdAt: true,
  updatedAt: false,
  underscored: true,
});

module.exports = OutboxMessage;
