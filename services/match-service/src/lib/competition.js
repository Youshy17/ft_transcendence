'use strict';
const { AppError } = require('./errors');
const { isUUID } = require('../middleware/validate');

// HTTP client for competition-service's /internal routes.
// Used for team rosters (lineups) and fixtures (admin sync). Permissions are NOT asked here:
// organizer/admin comes straight from the JWT roles.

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

module.exports = { getRoster, getFixture, unavailable };
