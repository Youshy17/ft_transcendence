'use strict';
const { AppError } = require('./errors');
const { verifyAccessToken } = require('./jwt');

// Every notification route needs a signed-in user: puts the token payload on req.user.
function requireAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.trim().split(/\s+/);
  if (!token || scheme.toLowerCase() !== 'bearer') {
    return next(new AppError(401, 'missing_token', 'Access token required.'));
  }
  try {
    req.user = verifyAccessToken(token);
    return next();
  } catch (_err) {
    return next(new AppError(401, 'invalid_token', 'Invalid or expired access token.'));
  }
}

module.exports = { requireAuth };
