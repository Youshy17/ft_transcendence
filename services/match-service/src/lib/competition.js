'use strict';
const { AppError } = require('./errors');
const { isUUID } = require('../middleware/validate');
const redis = require('./redis');

const MODERATOR_CACHE_SECONDS = 60;

// Builds the 503 error used when competition-service does not answer or sends bad data.
function unavailable() {
  return new AppError(503, 'dependency_unavailable', 'Competition-service unavailable or returned invalid data.');
}

// Sends a GET request to competition-service, with a limit of 3 seconds.
async function get(path) {
  const baseUrl = (process.env.COMPETITION_SERVICE_URL || '').replace(/\/$/, '');
  try {
    const response = await fetch(baseUrl + path, {
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw unavailable();
    }
    return await response.json();
  } catch (_error) {
    throw unavailable();
  }
}

// Returns the player ids of a team.
async function getRoster(teamId, tournamentId) {
  const data = await get(`/internal/teams/${teamId}/members`);

  const valid =
    data &&
    isUUID(data.teamId) &&
    data.teamId.toLowerCase() === teamId &&
    isUUID(data.tournamentId) &&
    data.tournamentId.toLowerCase() === tournamentId &&
    Array.isArray(data.playerIds) &&
    data.playerIds.every(isUUID);
  if (!valid) {
    throw unavailable();
  }

  return data.playerIds.map((id) => {
    return id.toLowerCase();
  });
}

// Returns a fixture of competition-service.
async function getFixture(fixtureId) {
  return get(`/internal/fixtures/${fixtureId}`);
}

// Asks competition-service if a user moderates a tournament, and keeps the answer 60 seconds in Redis.
async function isModerator(tournamentId, userId) {
  const cacheKey = `matches:moderator:${tournamentId}:${userId}`;
  if (redis.enabled) {
    const cached = await redis.client.get(cacheKey).catch(() => {
      return null;
    });
    if (cached === '1') {
      return true;
    }
    if (cached === '0') {
      return false;
    }
  }

  const data = await get(`/internal/tournaments/${tournamentId}/moderators/${userId}`);
  if (!data || typeof data.isModerator !== 'boolean') {
    throw unavailable();
  }

  if (redis.enabled) {
    await redis.client.set(cacheKey, data.isModerator ? '1' : '0', 'EX', MODERATOR_CACHE_SECONDS).catch(() => {});
  }
  return data.isModerator;
}

module.exports = { getRoster, getFixture, isModerator, unavailable };
