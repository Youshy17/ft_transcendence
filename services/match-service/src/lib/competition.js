'use strict';
const { AppError } = require('./errors');
const { isUUID } = require('../middleware/validate');
const redis = require('./redis');

const ROLE_CACHE_SECONDS = 60;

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

// Asks competition-service what a user is in a tournament: a moderator (or its creator), and its creator.
// Keeps the answer 60 seconds in Redis. Fails closed: a 503 when competition-service does not answer.
async function tournamentRole(tournamentId, userId) {
  const cacheKey = `matches:tournament-role:${tournamentId}:${userId}`;
  if (redis.enabled) {
    const cached = await redis.client.get(cacheKey).catch(() => {
      return null;
    });
    const role = parseRole(cached);
    if (role) {
      return role;
    }
  }

  const data = await get(`/internal/tournaments/${tournamentId}/moderators/${userId}`);
  if (!data || typeof data.isModerator !== 'boolean' || typeof data.isOrganizer !== 'boolean') {
    throw unavailable();
  }
  const role = { isModerator: data.isModerator, isOrganizer: data.isOrganizer };

  if (redis.enabled) {
    await redis.client.set(cacheKey, JSON.stringify(role), 'EX', ROLE_CACHE_SECONDS).catch(() => {});
  }
  return role;
}

// Reads a cached role, or returns null when there is none or it is not valid.
function parseRole(cached) {
  if (!cached) {
    return null;
  }
  try {
    const role = JSON.parse(cached);
    if (typeof role.isModerator === 'boolean' && typeof role.isOrganizer === 'boolean') {
      return role;
    }
  } catch (_error) {
    return null;
  }
  return null;
}

// Tells if a user moderates a tournament (its creator counts too).
async function isModerator(tournamentId, userId) {
  return (await tournamentRole(tournamentId, userId)).isModerator;
}

// Tells if a user created the tournament: an organizer may correct the results of their own tournaments.
async function isOrganizer(tournamentId, userId) {
  return (await tournamentRole(tournamentId, userId)).isOrganizer;
}

module.exports = { getRoster, getFixture, isModerator, isOrganizer, unavailable };
