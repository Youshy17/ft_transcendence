'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

// Every match.* RabbitMQ message, saved in the same transaction as the change (see lib/outbox.js).
// lib/db.js adds the seq column (publishing order); it is not in the model: Postgres fills it.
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
