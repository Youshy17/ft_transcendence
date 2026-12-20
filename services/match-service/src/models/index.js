
'use strict';

const Match = require('./match');
const Lineup = require('./lineup');
const MatchEvent = require('./match-event');
const ProcessedEvent = require('./processed-event');
const OutboxMessage = require('./outbox-message');

// One match contains many lineup entries.
Match.hasMany(Lineup, {
  foreignKey: 'matchId',
  as: 'lineups',
  onDelete: 'CASCADE',
});

Lineup.belongsTo(Match, {
  foreignKey: 'matchId',
  as: 'match',
});

// One match contains many match events.
Match.hasMany(MatchEvent, {
  foreignKey: 'matchId',
  as: 'events',
  onDelete: 'CASCADE',
});

MatchEvent.belongsTo(Match, {
  foreignKey: 'matchId',
  as: 'match',
});


module.exports = {
  Match,
  Lineup,
  MatchEvent,
  ProcessedEvent,
  OutboxMessage,
};
