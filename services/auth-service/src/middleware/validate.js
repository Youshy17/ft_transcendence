'use strict';

const { validRoles } = require('../lib/roles');
const { AppError, invalid } = require('../lib/errors');
const refreshTokens = require('../lib/refreshTokens');

function validateRegister(req, res, next) {
  const email = typeof req.body?.email === 'string' ? req.body?.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body?.password : '';

  if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return next(new AppError(400, 'invalid_email', 'Invalid email.'));
  }

  if (password.length < 8) {
    return next(new AppError(400, 'password_too_short', 'Password must have at least 8 characters.', { minimum: 8 }));
  }

  if (Buffer.byteLength(password) > 72) return next(invalid({ password: 'Maximum 72 UTF-8 bytes' }));
  req.validated = { email, password };
  return next();
}

function validateLogin(req, res, next) {
  const email = typeof req.body?.email === 'string' ? req.body?.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body?.password : '';

  if (!email || !password) {
    return next(invalid({ email: 'Email and password are required', password: 'Email and password are required' }));
  }

  if (Buffer.byteLength(password) > 72) return next(invalid({ password: 'Maximum 72 UTF-8 bytes' }));
  req.validated = { email, password };
  return next();
}

function validateRole(req, res, next) {
  const role = req.body?.role;

  if (!validRoles(role)) {
    return next(invalid({ role: 'Expected a nonempty unique array of admin, manager, player' }));
  }

  req.validated = { role };
  return next();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS = 50;

// ?ids=a,b,c -> 1 to 50 account ids
function validateIds(req, res, next) {
  const raw = typeof req.query.ids === 'string' ? req.query.ids : '';
  const ids = [...new Set(raw.split(',').map((id) => id.trim()).filter(Boolean))];

  if (ids.length === 0 || ids.length > MAX_IDS || !ids.every((id) => UUID.test(id))) {
    return next(invalid({ ids: `Send 1 to ${MAX_IDS} account ids.` }));
  }

  req.validated = { ids };
  return next();
}

function validateUserId(req, res, next) {
  if (!UUID.test(req.params.userId || '')) return next(invalid({ userId: 'Expected UUID' }));
  req.params.userId = req.params.userId.toLowerCase();
  return next();
}

function validatePassword(req, res, next) {
  const { currentPassword, newPassword } = req.body || {};
  if (currentPassword !== undefined && (typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword) > 72)) {
    return next(invalid({ currentPassword: 'Invalid password' }));
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return next(new AppError(400, 'password_too_short', 'Password must have at least 8 characters.', { minimum: 8 }));
  }
  if (Buffer.byteLength(newPassword) > 72) return next(invalid({ newPassword: 'Maximum 72 UTF-8 bytes' }));
  req.validated = { currentPassword, newPassword };
  return next();
}

function validateChallenge(req, res, next) {
  const { challengeId, code } = req.body || {};
  if (typeof challengeId !== 'string' || !UUID.test(challengeId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    return next(invalid({ challengeId: 'Expected UUID', code: 'Expected six-digit string' }));
  }
  req.validated = { challengeId: challengeId.toLowerCase(), code };
  return next();
}

function validateResend(req, res, next) {
  const { challengeId } = req.body || {};
  if (typeof challengeId !== 'string' || !UUID.test(challengeId)) return next(invalid({ challengeId: 'Expected UUID' }));
  req.validated = { challengeId: challengeId.toLowerCase() };
  return next();
}

// Increment and set the expiry in one atomic Redis operation.
const RATE_LIMIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], 60) end
return {count, redis.call('TTL', KEYS[1])}`;

async function loginRateLimit(req, res, next) {
  try {
    const [count, ttl] = await refreshTokens.call((client) => client.eval(RATE_LIMIT, 1, `ratelimit:login:${req.ip}`));
    if (count > 5) {
      const retryAfter = Math.max(1, ttl);
      res.set('Retry-After', String(retryAfter));
      return next(new AppError(429, 'too_many_attempts', 'Too many login attempts.', { retryAfter }));
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { UUID, validateRegister, validateLogin, validateRole, validateIds, validateUserId, validatePassword, validateChallenge, validateResend, loginRateLimit };
