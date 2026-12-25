'use strict';
const { AppError } = require('./errors');
const { isUUID } = require('../middleware/validate');
const redis = require('./redis');

// HTTP client for competition-service's /internal routes.
// Used for team rosters (lineups), fixtures (admin sync) and moderator checks (permissions).

function unavailable() {
  return new AppError(503, 'dependency_unavailable', 'Competition-service unavailable or returned invalid data.');
}

async function get(path) {
  const baseUrl = (process.env.COMPETITION_SERVICE_URL || '').replace(/\/$/, '');
  try {
    const response = await fetch(baseUrl + path, {
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw unavailable();
    return await response.json();
  } catch (_error) {
    throw unavailable();
  }
}

// Returns the lowercase player ids of a team, after checking the answer really is that team.
async function getRoster(teamId, tournamentId) {
  const data = await get(`/internal/teams/${teamId}/members`);

  const valid = data
    && isUUID(data.teamId) && data.teamId.toLowerCase() === teamId
    && isUUID(data.tournamentId) && data.tournamentId.toLowerCase() === tournamentId
    && Array.isArray(data.playerIds) && data.playerIds.every(isUUID);
  if (!valid) throw unavailable();

  return data.playerIds.map((id) => id.toLowerCase());
}

async function getFixture(fixtureId) {
  return get(`/internal/fixtures/${fixtureId}`);
}

// What this user is in this tournament: a moderator (or its creator), and its creator.
// competition-service decides. Answers are cached 60 s in Redis (when REDIS_URL is set) so every
// button press is not an HTTP call. Throws 503 if competition-service is down or answers garbage:
// we fail CLOSED (no access).
const ROLE_CACHE_SECONDS = 60;

async function tournamentRole(tournamentId, userId) {
  const cacheKey = `matches:tournament-role:${tournamentId}:${userId}`;
  if (redis.enabled) {
    const cached = await redis.client.get(cacheKey).catch(() => null);
    if (cached) {
      try {
        const role = JSON.parse(cached);
        if (typeof role.isModerator === 'boolean' && typeof role.isOrganizer === 'boolean') return role;
      } catch (_error) { /* ask again */ }
    }
  }
  const data = await get(`/internal/tournaments/${tournamentId}/moderators/${userId}`);
  if (!data || typeof data.isModerator !== 'boolean' || typeof data.isOrganizer !== 'boolean') throw unavailable();
  const role = { isModerator: data.isModerator, isOrganizer: data.isOrganizer };
  if (redis.enabled) {
    await redis.client.set(cacheKey, JSON.stringify(role), 'EX', ROLE_CACHE_SECONDS).catch(() => {});
  }
  return role;
}

async function isModerator(tournamentId, userId) {
  return (await tournamentRole(tournamentId, userId)).isModerator;
}

// Did this user create the tournament? (an organizer may correct the results of their own tournaments)
async function isOrganizer(tournamentId, userId) {
  return (await tournamentRole(tournamentId, userId)).isOrganizer;
}

module.exports = { getRoster, getFixture, isModerator, isOrganizer, unavailable };
