'use strict';
const { Op, QueryTypes } = require('sequelize');
const { sequelize } = require('./db');
const { Match, Lineup, MatchEvent } = require('../models');
const { AppError } = require('./errors');

const MATCH_FIELDS = [
  'id',
  'tournamentId',
  'round',
  'knockout',
  'halfDurationMinutes',
  'homeTeamId',
  'awayTeamId',
  'status',
  'scheduledAt',
  'startedAt',
  'finishedAt',
  'homeScore',
  'awayScore',
  'decidedBy',
  'penaltiesHome',
  'penaltiesAway',
  'winnerTeamId',
  'awarded',
  'correctedAt',
  'correctedById',
  'correctionReason',
];
const EVENT_FIELDS = [
  'id',
  'matchId',
  'type',
  'teamId',
  'minute',
  'playerId',
  'assistPlayerId',
  'ownGoal',
  'card',
  'playerInId',
  'createdAt',
];

// Copies only the given fields of a row.
function pick(row, fields) {
  const result = {};
  for (const field of fields) {
    result[field] = row[field];
  }
  return result;
}

// Returns the match fields that can be sent to the client.
function publicMatch(match) {
  return pick(match, MATCH_FIELDS);
}

// Returns the event fields that can be sent to the client.
function publicEvent(event) {
  return pick(event, EVENT_FIELDS);
}

// Builds the 404 error used when a match does not exist.
function matchNotFound() {
  return new AppError(404, 'match_not_found', 'Match not found.');
}

// Finds a match by its id, or fails with 404.
async function findMatch(id, options = {}) {
  const match = await Match.findByPk(id, options);
  if (!match) {
    throw matchNotFound();
  }
  return match;
}

// Returns one page of matches with the filters and the sort order asked by the client.
async function listMatches({ tournamentId, teamId, status, from, to, sort, order, page, limit }) {
  const where = {};
  if (tournamentId) {
    where.tournamentId = tournamentId;
  }
  if (status) {
    where.status = status;
  }
  if (teamId) {
    where[Op.or] = [{ homeTeamId: teamId }, { awayTeamId: teamId }];
  }
  if (from || to) {
    where.scheduledAt = {};
    if (from) {
      where.scheduledAt[Op.gte] = from;
    }
    if (to) {
      where.scheduledAt[Op.lte] = to;
    }
  }

  const { count, rows } = await Match.findAndCountAll({
    where,
    attributes: MATCH_FIELDS,
    order: [
      [sort, `${order} NULLS LAST`],
      ['id', 'ASC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });
  return { items: rows.map(publicMatch), total: count, page, limit };
}

// Returns the events of a match that were not undone, in timeline order.
async function activeEvents(matchId, transaction) {
  return MatchEvent.findAll({
    where: { matchId, deletedAt: null },
    order: [
      ['minute', 'ASC'],
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  });
}

// Returns the lineup rows of a match.
async function lineupRows(matchId, transaction) {
  return Lineup.findAll({ where: { matchId }, order: [['userId', 'ASC']], transaction });
}

// Locks a match in a transaction, checks its status, then runs a change on it.
async function withLockedMatch(id, expectedStatus, change) {
  return sequelize.transaction(async (transaction) => {
    const match = await findMatch(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (match.status !== expectedStatus) {
      throw new AppError(409, `match_not_${expectedStatus}`, `Match must be ${expectedStatus}.`);
    }
    return change(match, transaction);
  });
}

// Makes the changes on the matches of one tournament run one after the other.
async function lockTournament(tournamentId, transaction) {
  await sequelize.query('SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))', {
    replacements: { key: `matches:tournament:${tournamentId}` },
    type: QueryTypes.SELECT,
    transaction,
  });
}

// Creates the match of a fixture with the same id, or returns the one that already exists.
async function createMatchFromFixture(fixture, transaction) {
  const { fixtureId, ...fields } = fixture;
  const [match, created] = await Match.findOrCreate({
    where: { id: fixtureId },
    defaults: { ...fields, status: 'scheduled', homeScore: 0, awayScore: 0 },
    transaction,
  });
  return { match, created };
}

// Saves the id of an event, and returns false if this event was already processed.
async function markProcessed(eventId, transaction) {
  const rows = await sequelize.query(
    'INSERT INTO matches.processed_events (event_id, processed_at) VALUES (:eventId, NOW()) ON CONFLICT (event_id) DO NOTHING RETURNING event_id',
    { replacements: { eventId }, type: QueryTypes.SELECT, transaction },
  );
  return rows.length > 0;
}

module.exports = {
  MATCH_FIELDS,
  EVENT_FIELDS,
  publicMatch,
  publicEvent,
  findMatch,
  listMatches,
  activeEvents,
  lineupRows,
  withLockedMatch,
  lockTournament,
  createMatchFromFixture,
  markProcessed,
};
