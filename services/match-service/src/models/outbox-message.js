'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

// Outbox: RabbitMQ messages that MUST NOT be lost (match.finished).
// The row is written in the same transaction as the change, then lib/outbox.js publishes it
// and sets publishedAt. If RabbitMQ is down, the row just waits and is retried.
//
// SQL (run once on the matches database):
//   CREATE TABLE IF NOT EXISTS matches.outbox (
//     id           UUID PRIMARY KEY,               -- = payload.eventId
//     routing_key  TEXT NOT NULL,
//     payload      JSONB NOT NULL,
//     attempts     INTEGER NOT NULL DEFAULT 0,
//     created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
//     published_at TIMESTAMPTZ
//   );
//   CREATE INDEX IF NOT EXISTS outbox_unpublished_idx
//     ON matches.outbox (created_at) WHERE published_at IS NULL;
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
