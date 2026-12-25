'use strict';
const { Op, QueryTypes } = require('sequelize');
const { sequelize } = require('./db');
const { Match, Lineup, MatchEvent } = require('../models');
const { AppError } = require('./errors');

// All database access for matches lives here (like authStore.js in auth-service).

// Explicit response shapes: never leak internal fields (createdById, deletedAt, ...).
const MATCH_FIELDS = [
  'id', 'tournamentId', 'round', 'knockout', 'halfDurationMinutes', 'homeTeamId', 'awayTeamId',
  'status', 'scheduledAt', 'startedAt', 'finishedAt', 'homeScore', 'awayScore',
  'decidedBy', 'penaltiesHome', 'penaltiesAway', 'winnerTeamId',
  'awarded', 'correctedAt', 'correctedById', 'correctionReason',
];
const EVENT_FIELDS = [
  'id', 'matchId', 'type', 'teamId', 'minute', 'playerId', 'assistPlayerId',
  'ownGoal', 'card', 'playerInId', 'createdAt',
];

function pick(row, fields) {
  const result = {};
  for (const field of fields) result[field] = row[field];
  return result;
}

function publicMatch(match) {
  return pick(match, MATCH_FIELDS);
}

function publicEvent(event) {
  return pick(event, EVENT_FIELDS);
}

function matchNotFound() {
  return new AppError(404, 'match_not_found', 'Match not found.');
}

// ---------- reads ----------

async function findMatch(id, options = {}) {
  const match = await Match.findByPk(id, options);
  if (!match) throw matchNotFound();
  return match;
}

async function listMatches({ tournamentId, teamId, status, from, to, sort, order, page, limit }) {
  const where = {};
  if (tournamentId) where.tournamentId = tournamentId;
  if (status) where.status = status;
  if (teamId) where[Op.or] = [{ homeTeamId: teamId }, { awayTeamId: teamId }];
  if (from || to) {
    where.scheduledAt = {};
    if (from) where.scheduledAt[Op.gte] = from;
    if (to) where.scheduledAt[Op.lte] = to;
  }

  const { count, rows } = await Match.findAndCountAll({
    where,
    attributes: MATCH_FIELDS,
    order: [[sort, `${order} NULLS LAST`], ['id', 'ASC']],
    limit,
    offset: (page - 1) * limit,
  });
  return { items: rows.map(publicMatch), total: count, page, limit };
}

// Active (not undone) events in timeline order.
async function activeEvents(matchId, transaction) {
  return MatchEvent.findAll({
    where: { matchId, deletedAt: null },
    order: [['minute', 'ASC'], ['createdAt', 'ASC'], ['id', 'ASC']],
    transaction,
  });
}

async function lineupRows(matchId, transaction) {
  return Lineup.findAll({ where: { matchId }, order: [['userId', 'ASC']], transaction });
}

// ---------- writes ----------

// Every organizer write goes through here:
//   1. open a transaction
//   2. lock the match row (SELECT ... FOR UPDATE) so two organizers pressing buttons
//      at the same time are handled one after the other
//   3. check the match is in the expected status
//   4. run the change
// The caller publishes RabbitMQ events and Socket.IO broadcasts AFTER this resolves (after commit).
async function withLockedMatch(id, expectedStatus, change) {
  return sequelize.transaction(async (transaction) => {
    const match = await findMatch(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (match.status !== expectedStatus) {
      throw new AppError(409, `match_not_${expectedStatus}`, `Match must be ${expectedStatus}.`);
    }
    return change(match, transaction);
  });
}

// Serializes fixture creation/cancellation for one tournament (Postgres advisory lock).
async function lockTournament(tournamentId, transaction) {
  await sequelize.query('SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))', {
    replacements: { key: `matches:tournament:${tournamentId}` },
    type: QueryTypes.SELECT,
    transaction,
  });
}

// Match id = fixture id. Returns { match, created } (created=false if it already existed).
async function createMatchFromFixture(fixture, transaction) {
  const { fixtureId, ...fields } = fixture;
  const [match, created] = await Match.findOrCreate({
    where: { id: fixtureId },
    defaults: { ...fields, status: 'scheduled', homeScore: 0, awayScore: 0 },
    transaction,
  });
  return { match, created };
}

// Inserts the event id; returns false if we already processed it (RabbitMQ can redeliver).
async function markProcessed(eventId, transaction) {
  const rows = await sequelize.query(
    'INSERT INTO matches.processed_events (event_id, processed_at) VALUES (:eventId, NOW()) ON CONFLICT (event_id) DO NOTHING RETURNING event_id',
    { replacements: { eventId }, type: QueryTypes.SELECT, transaction },
  );
  return rows.length > 0;
}

module.exports = {
  MATCH_FIELDS, EVENT_FIELDS, publicMatch, publicEvent,
  findMatch, listMatches, activeEvents, lineupRows,
  withLockedMatch, lockTournament, createMatchFromFixture, markProcessed,
};
