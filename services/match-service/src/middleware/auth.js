'use strict';
const { AppError } = require('../lib/errors');
const { verifyAccessToken } = require('../lib/jwt');
const competition = require('../lib/competition');

// Reads the access token from the "Authorization: Bearer <token>" header.
function getBearerToken(req) {
  const header = req.get('authorization');
  if (!header) {
    return null;
  }

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2) {
    return null;
  }
  if (parts[0].toLowerCase() !== 'bearer') {
    return null;
  }

  return parts[1];
}

// Returns the content of the access token, or fails with 401 if the token is missing or bad.
function readToken(req) {
  const token = getBearerToken(req);
  if (!token) {
    throw new AppError(401, 'invalid_token', 'Invalid access token.');
  }
  try {
    return { payload: verifyAccessToken(token) };
  } catch (_error) {
    throw new AppError(401, 'invalid_token', 'Invalid or expired access token.');
  }
}

// Lets the request continue only with a valid access token.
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

// Reads the token if there is one, and treats the user as a guest if it is missing or bad.
function optionalAuth(req, _res, next) {
  if (req.get('authorization') === undefined) {
    return next();
  }
  try {
    req.auth = readToken(req);
  } catch (_error) {
    req.auth = null;
  }
  return next();
}

// Lets the request continue only if the user has one of the allowed roles.
function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError(401, 'missing_token', 'Access token required.'));
    }
    const roles = req.auth.payload.roles;
    const hasRole = allowedRoles.some((role) => {
      return roles.includes(role);
    });
    if (!hasRole) {
      return next(new AppError(403, 'forbidden', 'Insufficient permissions.'));
    }
    return next();
  };
}

// Refuses the user with 403 if they are not an admin or a moderator of this tournament.
async function assertCanOrganize(payload, tournamentId) {
  if (payload.roles.includes('admin')) {
    return;
  }
  const allowed = await competition.isModerator(tournamentId, payload.sub);
  if (!allowed) {
    throw new AppError(403, 'forbidden', 'Only an admin or a moderator of this tournament can do this.');
  }
}

// Does the same check as assertCanOrganize, but returns true or false instead of failing.
async function canOrganize(payload, tournamentId) {
  try {
    await assertCanOrganize(payload, tournamentId);
    return true;
  } catch (_error) {
    return false;
  }
}

// Refuses the user with 403 if they cannot correct a finished match: only an admin, or an organizer who
// created the tournament. Moderators run matches but cannot change a result afterwards.
async function assertCanCorrect(payload, tournamentId) {
  if (payload.roles.includes('admin')) {
    return;
  }
  const allowed = payload.roles.includes('organizer') && (await competition.isOrganizer(tournamentId, payload.sub));
  if (!allowed) {
    throw new AppError(403, 'forbidden', 'Only an admin or the organizer who created this tournament can correct a finished match.');
  }
}

// Does the same check as assertCanCorrect, but returns true or false instead of failing.
async function canCorrect(payload, tournamentId) {
  try {
    await assertCanCorrect(payload, tournamentId);
    return true;
  } catch (_error) {
    return false;
  }
}

module.exports = {
  getBearerToken,
  requireAuth,
  optionalAuth,
  requireRole,
  assertCanOrganize,
  canOrganize,
  assertCanCorrect,
  canCorrect,
};
