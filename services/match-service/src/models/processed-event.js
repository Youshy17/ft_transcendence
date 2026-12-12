
'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

const ProcessedEvent = sequelize.define('ProcessedEvent', {
  eventId: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
  },

  processedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },

}, {
  tableName: 'processed_events',
  schema: 'matches',
  timestamps: false,
  underscored: true,
});

module.exports = ProcessedEvent;
