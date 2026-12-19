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

// Is this user a moderator (or the creator) of this tournament? competition-service decides.
// Answers are cached 60 s in Redis (when REDIS_URL is set) so every button press is not an HTTP call.
// Throws 503 if competition-service is down or answers garbage: we fail CLOSED (no access).
const MODERATOR_CACHE_SECONDS = 60;

async function isModerator(tournamentId, userId) {
  const cacheKey = `matches:moderator:${tournamentId}:${userId}`;
  if (redis.enabled) {
    const cached = await redis.client.get(cacheKey).catch(() => null);
    if (cached === '1') return true;
    if (cached === '0') return false;
  }

  const data = await get(`/internal/tournaments/${tournamentId}/moderators/${userId}`);
  if (!data || typeof data.isModerator !== 'boolean') throw unavailable();

  if (redis.enabled) {
    await redis.client.set(cacheKey, data.isModerator ? '1' : '0', 'EX', MODERATOR_CACHE_SECONDS).catch(() => {});
  }
  return data.isModerator;
}

module.exports = { getRoster, getFixture, isModerator, unavailable };
