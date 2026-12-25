'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

const Match = sequelize.define('Match', {
  id: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
  },

  tournamentId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  round: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },

  knockout: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },

  homeTeamId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  awayTeamId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  status: {
    type: DataTypes.ENUM(
      'scheduled',
      'live',
      'finished',
      'cancelled'
    ),
    allowNull: false,
    defaultValue: 'scheduled',
  },

  halfDurationMinutes: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 45,
    validate: { min: 1, max: 45 },
  },

  scheduledAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

  startedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

  finishedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

  homeScore: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: { min: 0 },
  },

  awayScore: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: { min: 0 },
  },

  decidedBy: {
    type: DataTypes.ENUM(
      'regular',
      'extra_time',
      'penalties'
    ),
    allowNull: true,
  },

  penaltiesHome: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: { min: 0 },
  },

  penaltiesAway: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: { min: 0 },
  },

  winnerTeamId: {
    type: DataTypes.UUID,
    allowNull: true,
  },

  // Set by POST /:id/corrections. awarded: the win was given to winnerTeamId whatever the score.
  awarded: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },

  correctedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

  correctedById: {
    type: DataTypes.UUID,
    allowNull: true,
  },

  correctionReason: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },

  startedById: {
    type: DataTypes.UUID,
    allowNull: true,
  },

  finishedById: {
    type: DataTypes.UUID,
    allowNull: true,
  },

}, {
  tableName: 'matches',
  schema: 'matches',
  timestamps: true,
  underscored: true,

  indexes: [
    {
      fields: ['tournament_id', 'status'],
    },
    {
      fields: ['scheduled_at'],
    },
  ],

  validate: {
    // Refuses a match where a team plays against itself.
    differentTeams() {
      if (this.homeTeamId === this.awayTeamId) {
        throw new Error('Home team and away team must be different');
      }
    },
  },
});

module.exports = Match;
