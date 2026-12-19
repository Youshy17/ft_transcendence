'use strict';
const { AppError } = require('../lib/errors');
const { verifyAccessToken } = require('../lib/jwt');

// Only these global roles (from the JWT) may run a match: lineups, start, events, undo, finish.
const ORGANIZER_ROLES = ['admin', 'organizer'];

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
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) 
      return next(new AppError(401, 'missing_token', 'Access token required.'));
    const roles = req.auth.payload.roles;
    if (!allowedRoles.some((role) => roles.includes(role))) {
      return next(new AppError(403, 'forbidden', 'Insufficient permissions.'));
    }
    return next();
  };
}

// true when the JWT payload has admin or organizer.
function isOrganizer(payload) {
  if (!payload) return false;
  return payload.roles.some((role) => ORGANIZER_ROLES.includes(role));
}

function requireOrganizer(req, _res, next) {
  if (!req.auth) return next(new AppError(401, 'missing_token', 'Access token required.'));
  if (!isOrganizer(req.auth.payload)) {
    return next(new AppError(403, 'forbidden', 'Only an admin or an organizer can do this.'));
  }
  return next();
}

module.exports = { ORGANIZER_ROLES, getBearerToken, requireAuth, optionalAuth, requireRole, isOrganizer, requireOrganizer };
