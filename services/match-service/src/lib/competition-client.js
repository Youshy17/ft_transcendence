'use strict';
const { ApiError } = require('./errors');
const { isUUID } = require('../middleware/validate');
function unavailable() { return new ApiError(503, 'dependency_unavailable', 'Competition-service unavailable or returned invalid data.'); }
function createCompetitionClient({ baseUrl = process.env.COMPETITION_SERVICE_URL, fetchImpl = globalThis.fetch } = {}) {
  async function get(path) {
    try {
      const response = await fetchImpl(`${baseUrl.replace(/\/$/,'')}${path}`, { signal: AbortSignal.timeout(3000), redirect: 'error', headers: {Accept:'application/json'} });
      if (!response.ok) throw unavailable();
      return await response.json();
    } catch (_error) { throw unavailable(); }
  }
  return {
    async isModerator(tournamentId,userId) {
      const data = await get(`/internal/tournaments/${tournamentId}/moderators/${userId}`);
      if (!data || typeof data.isModerator !== 'boolean') throw unavailable();
      return data.isModerator;
    },
    async getRoster(teamId,tournamentId) {
      const data = await get(`/internal/teams/${teamId}/members`);
      if (!data || !isUUID(data.teamId) || data.teamId.toLowerCase() !== teamId || !isUUID(data.tournamentId) || data.tournamentId.toLowerCase() !== tournamentId || !Array.isArray(data.playerIds) || !data.playerIds.every(isUUID)) throw unavailable();
      return data.playerIds.map(id => id.toLowerCase());
    },
    getFixture(fixtureId) { return get(`/internal/fixtures/${fixtureId}`); },
  };
}
module.exports = { createCompetitionClient, unavailable };
