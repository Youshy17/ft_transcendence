'use strict';
const { AppError } = require('../lib/errors');
const { verifyAccessToken } = require('../lib/jwt');
const competition = require('../lib/competition');

function getBearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2) return null;
  if (parts[0].toLowerCase() !== 'bearer') return null;

  return parts[1];
}

// Reads and verifies the token. Puts { payload } on req.auth. Throws 401 on a bad token.
function readToken(req) {
  const token = getBearerToken(req);
  if (!token) throw new AppError(401, 'invalid_token', 'Invalid access token.');
  try {
    return { payload: verifyAccessToken(token) };
  } catch (_error) {
    throw new AppError(401, 'invalid_token', 'Invalid or expired access token.');
  }
}

// Writes: a token is required.
function requireAuth(req, _res, next) {
  if (req.get('authorization') === undefined) {
    return next(new AppError(401, 'missing_token', 'Access token required.'));
  }
  try {
    req.auth = readToken(req);
    return next();
  } catch (error) {
    return next(error);
  }
}

// Reads: guests are fine, but a token that IS sent must be valid.
function optionalAuth(req, _res, next) {
  if (req.get('authorization') === undefined) return next();
  try {
    req.auth = readToken(req);
  } catch (error) {
    req.auth = null ;
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) return next(new AppError(401, 'missing_token', 'Access token required.'));
    const roles = req.auth.payload.roles;
    if (!allowedRoles.some((role) => roles.includes(role))) {
      return next(new AppError(403, 'forbidden', 'Insufficient permissions.'));
    }
    return next();
  };
}

// Per-tournament permission: admin always; otherwise competition-service must say the user
// moderates this tournament. Call it AFTER loading the match (we need match.tournamentId).
// Throws 403 if not allowed, 503 if competition-service can't answer (fail closed).
async function assertCanOrganize(payload, tournamentId) {
  if (payload.roles.includes('admin')) return;
  const allowed = await competition.isModerator(tournamentId, payload.sub);
  if (!allowed) throw new AppError(403, 'forbidden', 'Only an admin or a moderator of this tournament can do this.');
}

// Same check, but never throws: used for the canOrganize flag in GET /:id.
async function canOrganize(payload, tournamentId) {
  try {
    await assertCanOrganize(payload, tournamentId);
    return true;
  } catch (_error) {
    return false;
  }
}

// Correcting a finished match: an admin, or an organizer who created the tournament.
// Moderators run matches but cannot change a result afterwards.
async function assertCanCorrect(payload, tournamentId) {
  if (payload.roles.includes('admin')) return;
  const allowed = payload.roles.includes('organizer') && await competition.isOrganizer(tournamentId, payload.sub);
  if (!allowed) {
    throw new AppError(403, 'forbidden', 'Only an admin or the organizer who created this tournament can correct a finished match.');
  }
}

// Same check, but never throws: used for the canCorrect flag in GET /:id.
async function canCorrect(payload, tournamentId) {
  try {
    await assertCanCorrect(payload, tournamentId);
    return true;
  } catch (_error) {
    return false;
  }
}

module.exports = {
  getBearerToken, requireAuth, optionalAuth, requireRole, assertCanOrganize, canOrganize, assertCanCorrect, canCorrect,
};
