'use strict';

const authStore = require('../lib/authStore');
const { verifyAccessToken } = require('../lib/jwt');
const { AppError } = require('../lib/errors');
const { validRoles } = require('../lib/roles');
const { UUID } = require('./validate');

// Reads the access token from the "Authorization: Bearer <token>" header.
function getBearerToken(req) {
  const header = req.get('authorization');
  if (!header)
    return null;

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2)
    return null;
  if (parts[0].toLowerCase() !== 'bearer')
    return null;

  return parts[1];
}

// Lets the request continue only with a valid access token of an active account.
function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  if (!token)
    return next(new AppError(401, req.get('authorization') ? 'invalid_token' : 'missing_token', 'Access token required.'));

  try {
    const payload = verifyAccessToken(token);
    if (!UUID.test(payload.sub || '') || !validRoles(payload.roles) || !Number.isInteger(payload.exp) ||
        (payload.role !== undefined && JSON.stringify(payload.roles) !== JSON.stringify(payload.role))) {
      return next(new AppError(401, 'invalid_token', 'Invalid access token.'));
    }
    Promise.resolve(authStore.findById(payload.sub)).then((user) => {
      if (!user)
        return next(new AppError(401, 'invalid_token', 'Invalid access token.'));
      if (user.disabledAt)
        return next(new AppError(403, 'account_disabled', 'Account is disabled.'));
      req.auth = { user, payload };
      return next();
    }).catch(next);
  }
  catch (_error) {
    return next(new AppError(401, 'invalid_token', 'Invalid access token.'));
  }
}

// Lets the request continue only if the user has one of the allowed roles.
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const user = req.auth && req.auth.user;
    if (!user)
      return next(new AppError(401, 'missing_token', 'Access token required.'));
    if (!allowedRoles.some((role) => user.role.includes(role) && req.auth.payload.roles.includes(role))) {
      return next(new AppError(403, 'forbidden', 'Insufficient permissions.'));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, getBearerToken };
