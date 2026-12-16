'use strict';

const authStore = require('../lib/authStore');
const { verifyAccessToken } = require('../lib/jwt');
const { AppError } = require('../lib/errors');
const { validRoles } = require('../lib/roles');
const { UUID } = require('./validate');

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

function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  if (!token)
    return next(new AppError(401, req.get('authorization') ? 'invalid_token' : 'missing_token', 'Access token required.'));

  try {
    const payload = verifyAccessToken(token);
    if (!UUID.test(payload.sub || '') || !validRoles(payload.role) || !Number.isInteger(payload.exp) ||
        (payload.roles !== undefined && JSON.stringify(payload.role) !== JSON.stringify(payload.roles))) {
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

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const user = req.auth && req.auth.user;
    if (!user)
      return next(new AppError(401, 'missing_token', 'Access token required.'));
    if (!allowedRoles.some((role) => user.role.includes(role) && req.auth.payload.role.includes(role))) {
      return next(new AppError(403, 'forbidden', 'Insufficient permissions.'));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, getBearerToken };

