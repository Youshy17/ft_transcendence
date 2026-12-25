'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

// Outbox: every match.* RabbitMQ message (see lib/outbox.js).
// The row is written in the same transaction as the change, then lib/outbox.js publishes it
// and sets publishedAt. If RabbitMQ is down, the row just waits and is retried.
//
// The table is created on startup by lib/db.js initialize(), which also adds the seq column
// (publishing order) and its index. seq is not in the model: Postgres fills it.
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
