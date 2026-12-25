'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../lib/db');

const MatchEvent = sequelize.define('MatchEvent', {
  id: {
    type: DataTypes.UUID,
    allowNull: false,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },

  matchId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  type: {
    type: DataTypes.ENUM(
      'goal',
      'card',
      'substitution'
    ),
    allowNull: false,
  },

  teamId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  minute: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: {
      min: 0,
      max: 150,
    },
  },

  playerId: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  assistPlayerId: {
    type: DataTypes.UUID,
    allowNull: true,
  },

  ownGoal: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },

  card: {
    type: DataTypes.ENUM('yellow', 'red'),
    allowNull: true,
  },

  playerInId: {
    type: DataTypes.UUID,
    allowNull: true,
  },

  createdById: {
    type: DataTypes.UUID,
    allowNull: false,
  },

  deletedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },

  deletedById: {
    type: DataTypes.UUID,
    allowNull: true,
  },

}, {
  tableName: 'match_events',
  schema: 'matches',
  timestamps: true,
  createdAt: true,
  updatedAt: false,
  underscored: true,

  indexes: [
    {
      fields: ['match_id', 'minute'],
    },
  ],

  validate: {
    // Refuses an event that has fields of another event type, or that misses a required field.
    eventFields() {
      if (this.type === 'goal') {
        if (this.card != null || this.playerInId != null ||
            (this.ownGoal && this.assistPlayerId != null)) {
          throw new Error('Invalid fields for a goal');
        }
      }

      if (this.type === 'card') {
        if (!this.card ||
            this.assistPlayerId != null ||
            this.playerInId != null ||
            this.ownGoal) {
          throw new Error('Invalid fields for a card');
        }
      }

      if (this.type === 'substitution') {
        if (!this.playerInId ||
            this.card != null ||
            this.assistPlayerId != null ||
            this.ownGoal) {
          throw new Error('Invalid fields for a substitution');
        }
      }
    },
  },
});

module.exports = MatchEvent;
