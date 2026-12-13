'use strict';
const { Op } = require('sequelize');
const { ApiError } = require('../lib/errors');

// Explicit DTOs: never expose internal actor/deletion fields accidentally.
const MATCH_FIELDS = [
  'id', 'tournamentId', 'round', 'knockout', 'homeTeamId', 'awayTeamId',
  'status', 'scheduledAt', 'startedAt', 'finishedAt', 'homeScore', 'awayScore',
  'decidedBy', 'penaltiesHome', 'penaltiesAway', 'winnerTeamId',
];
const EVENT_FIELDS = [
  'id', 'matchId', 'type', 'teamId', 'minute', 'playerId', 'assistPlayerId',
  'ownGoal', 'card', 'playerInId', 'createdAt',
];

function pick(row, fields) {
  return Object.fromEntries(fields.map(field => [field, row[field]]));
}

// Injecting models makes this service testable without a running database.
function createMatchesService({ Match, MatchEvent, Lineup }) {
  async function requireMatch(id) {
    const match = await Match.findByPk(id, { attributes: MATCH_FIELDS });
    if (!match) throw new ApiError(404, 'match_not_found', 'Match not found.');
    return match;
  }

  async function listMatches(query) {
    const { tournamentId, teamId, status, from, to, sort, order, page, limit } = query;
    const where = {};
    if (tournamentId) where.tournamentId = tournamentId;
    if (status) where.status = status;
    if (teamId) {
      where[Op.or] = [{ homeTeamId: teamId }, { awayTeamId: teamId }];
    }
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
    return { items: rows.map(row => pick(row, MATCH_FIELDS)), total: count, page, limit };
  }

  async function getMatch(id) {
    return pick(await requireMatch(id), MATCH_FIELDS);
  }

  async function getEvents(id) {
    await requireMatch(id); // Distinguish unknown match from a match with zero events.
    const events = await MatchEvent.findAll({
      where: { matchId: id, deletedAt: null },
      attributes: EVENT_FIELDS,
      order: [['minute', 'ASC'], ['createdAt', 'ASC'], ['id', 'ASC']],
    });
    return events.map(event => pick(event, EVENT_FIELDS));
  }

  async function getLineups(id) {
    const match = await requireMatch(id);
    const rows = await Lineup.findAll({
      where: { matchId: id },
      attributes: ['teamId', 'userId', 'role'],
      order: [['userId', 'ASC']],
    });
    function group(teamId) {
      const players = rows.filter(row => row.teamId === teamId);
      return {
        teamId,
        starters: players.filter(row => row.role === 'starter').map(row => row.userId),
        bench: players.filter(row => row.role === 'bench').map(row => row.userId),
      };
    }
    return { home: group(match.homeTeamId), away: group(match.awayTeamId) };
  }

  return { listMatches, getMatch, getEvents, getLineups };
}

module.exports = { createMatchesService, MATCH_FIELDS, EVENT_FIELDS, pick };
