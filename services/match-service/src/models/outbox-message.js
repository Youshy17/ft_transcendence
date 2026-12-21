'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

// Outbox: RabbitMQ messages that MUST NOT be lost (match.finished).
// The row is written in the same transaction as the change, then lib/outbox.js publishes it
// and sets publishedAt. If RabbitMQ is down, the row just waits and is retried.
//
// The table and its index are created on startup by lib/db.js initialize().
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
