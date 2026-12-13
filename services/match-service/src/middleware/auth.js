'use strict';
const { ApiError } = require('../lib/errors');
const jwt = require('../lib/jwt');
function createAuth(verify = jwt.verifyAccessToken) {
  function authenticate(required) {
    return (req, _res, next) => {
      const header = req.get('authorization');
      if (header === undefined) return required ? next(new ApiError(401, 'missing_token', 'Access token required.')) : next();
      const parts = header.trim().split(/\s+/);
      if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return next(new ApiError(401, 'invalid_token', 'Invalid access token.'));
      try { req.auth = { payload: verify(parts[1]) }; }
      catch (_error) { return next(new ApiError(401, 'invalid_token', 'Invalid or expired access token.')); }
      return next();
    };
  }
  function requireRole(...roles) {
    return (req, _res, next) => {
      if (!req.auth) return next(new ApiError(401, 'missing_token', 'Access token required.'));
      if (!roles.some(role => req.auth.payload.roles.includes(role))) return next(new ApiError(403, 'forbidden', 'Insufficient permissions.'));
      return next();
    };
  }
  return { requireAuth: authenticate(true), optionalAuth: authenticate(false), requireRole };
}
module.exports = { createAuth, ...createAuth() };
