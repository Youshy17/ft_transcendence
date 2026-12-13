'use strict';
const { ApiError } = require('../lib/errors');
function createModeratorCheck({ competition, redis }) {
  async function canModerate(payload,tournamentId) {
    if (!payload) return false;
    if (payload.roles.includes('admin')) return true;
    const key = `matches:mod:${tournamentId}:${payload.sub}`;
    if (redis) {
      try { const cached = await redis.get(key); if (cached === '1' || cached === '0') return cached === '1'; }
      catch (_error) { /* Redis is a cache; fall back to authoritative HTTP. */ }
    }
    const allowed = await competition.isModerator(tournamentId,payload.sub);
    if (redis) { try { await redis.set(key,allowed ? '1' : '0','EX',60); } catch (_error) {} }
    return allowed;
  }
  async function assertCanModerate(payload,match) {
    if (!await canModerate(payload,match.tournamentId)) throw new ApiError(403,'forbidden','Not a moderator of this tournament.');
  }
  return { canModerate, assertCanModerate };
}
module.exports = { createModeratorCheck };
