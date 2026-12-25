'use strict';
const crypto = require('node:crypto');
const { AppError } = require('./errors');
const { call, keyForPurpose } = require('./refreshTokens');
const mailer = require('./mailer');

const TTL = 600;
const RESEND_COOLDOWN = 60;
const MAX_ATTEMPTS = 5;

// Returns the Redis key of a challenge.
function key(id) {
  return `auth:2fa:${id}`;
}

// Returns the Redis key that exists while the user must wait before asking for a new code.
function cooldown(id) {
  return `auth:2fa:resend:${id}`;
}

// Creates a random 6-digit code.
function generateCode() {
  const number = crypto.randomInt(0, 1000000);
  return String(number).padStart(6, '0');
}

// Hashes the code, so the code itself is never stored.
function codeHash(id, code) {
  return crypto
    .createHmac('sha256', keyForPurpose('2fa'))
    .update(`${id}:${code}`)
    .digest('hex');
}

// Creates a fingerprint of the password and Google link, to refuse a code if they changed since it was sent.
function credentialStamp(user) {
  const passwordHash = user.passwordHash || '';
  const googleId = user.googleId || '';
  return crypto
    .createHmac('sha256', keyForPurpose('credential'))
    .update(`${user.id}:${passwordHash}:${googleId}`)
    .digest('hex');
}

// Hides most of the email, for example "m***@gmail.com".
function emailHint(email) {
  const firstLetter = email[0];
  const domain = email.split('@')[1];
  return `${firstLetter}***@${domain}`;
}

// Builds the error used when a challenge has expired or was already used.
function expired() {
  return new AppError(410, 'challenge_expired', 'Challenge expired or already used.');
}

// Builds the error used when the user must wait before trying again.
function throttle(seconds) {
  return new AppError(429, 'too_many_attempts', 'Too many attempts.', { retryAfter: Math.max(1, seconds) });
}

// Lua script that saves a new challenge and starts its resend cooldown.
const CREATE = `
redis.call('HSET', KEYS[1],
  'userId', ARGV[1],
  'purpose', ARGV[2],
  'codeHash', ARGV[3],
  'attempts', '0',
  'sessionMeta', ARGV[4],
  'email', ARGV[5],
  'credentialStamp', ARGV[6])
redis.call('EXPIRE', KEYS[1], ARGV[7])
redis.call('SET', KEYS[2], '1', 'EX', ARGV[8])
return 1
`;

// Lua script that checks a code, counts the wrong attempts and deletes the challenge on success.
const VERIFY = `
local purpose = redis.call('HGET', KEYS[1], 'purpose')
if not purpose or purpose ~= ARGV[1] then
  return {'expired'}
end

local uid = redis.call('HGET', KEYS[1], 'userId')
if ARGV[2] ~= '' and uid ~= ARGV[2] then
  return {'expired'}
end

local maxAttempts = tonumber(ARGV[4])
local ttl = redis.call('TTL', KEYS[1])
local attempts = tonumber(redis.call('HGET', KEYS[1], 'attempts') or '0')
if attempts >= maxAttempts then
  return {'limited', ttl}
end

if redis.call('HGET', KEYS[1], 'codeHash') ~= ARGV[3] then
  attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
  if attempts >= maxAttempts then
    return {'limited', ttl}
  end
  return {'wrong', maxAttempts - attempts}
end

local meta = redis.call('HGET', KEYS[1], 'sessionMeta')
local stamp = redis.call('HGET', KEYS[1], 'credentialStamp')
redis.call('DEL', KEYS[1], KEYS[2])
return {'ok', uid, meta, stamp}
`;

// Lua script that replaces the code of a challenge if the cooldown is over.
const RESEND = `
local purpose = redis.call('HGET', KEYS[1], 'purpose')
if purpose ~= 'login' and purpose ~= 'verify_email' then
  return {'expired'}
end

local ttl = redis.call('TTL', KEYS[1])
local attempts = tonumber(redis.call('HGET', KEYS[1], 'attempts') or '0')
if attempts >= tonumber(ARGV[2]) then
  return {'limited', ttl}
end

local wait = redis.call('TTL', KEYS[2])
if wait >= 0 then
  return {'limited', wait}
end

redis.call('HSET', KEYS[1], 'codeHash', ARGV[1])
redis.call('SET', KEYS[2], '1', 'EX', ARGV[3])
return {'ok', redis.call('HGET', KEYS[1], 'email'), purpose}
`;

// Creates a challenge and sends its code by email.
async function createChallenge(user, purpose, meta = {}) {
  const id = crypto.randomUUID();
  const code = generateCode();

  await call((client) => client.eval(
    CREATE, 2, key(id), cooldown(id),
    user.id, purpose, codeHash(id, code), JSON.stringify(meta),
    user.email, credentialStamp(user), TTL, RESEND_COOLDOWN,
  ));

  try {
    await mailer.sendVerificationCode(user.email, code, purpose);
  } catch (error) {
    await call((client) => client.del(key(id), cooldown(id))).catch(() => {});
    throw error;
  }

  return { challengeId: id, expiresIn: TTL, emailHint: emailHint(user.email) };
}

// Checks the code sent by the user and returns the user id saved in the challenge.
async function verifyChallenge(id, code, purpose, userId = '') {
  const result = await call((client) => client.eval(
    VERIFY, 2, key(id), cooldown(id),
    purpose, userId, codeHash(id, code), MAX_ATTEMPTS,
  ));
  const [status, first, second, third] = result;

  if (status === 'expired') throw expired();
  if (status === 'limited') throw throttle(first);
  if (status === 'wrong') {
    throw new AppError(400, 'invalid_code', 'This code is not valid.', { attemptsLeft: first });
  }
  if (status !== 'ok') throw expired();

  return { userId: first, meta: JSON.parse(second), credentialStamp: third };
}

// Sends a new code for an existing challenge.
async function resend(id) {
  const code = generateCode();
  const result = await call((client) => client.eval(
    RESEND, 2, key(id), cooldown(id),
    codeHash(id, code), MAX_ATTEMPTS, RESEND_COOLDOWN,
  ));
  const [status, value, purpose] = result;

  if (status === 'expired') throw expired();
  if (status === 'limited') throw throttle(value);

  await mailer.sendVerificationCode(value, code, purpose);
}

// Refuses to enable 2FA twice, or to disable it when it is off.
function assertMode(user, purpose) {
  if (purpose === 'enable' && user.twoFactorEnabled) {
    throw new AppError(409, 'two_factor_already_enabled', 'Two-factor authentication already enabled.');
  }
  if (purpose === 'disable' && !user.twoFactorEnabled) {
    throw new AppError(409, 'two_factor_not_enabled', 'Two-factor authentication not enabled.');
  }
}

module.exports = { generateCode, codeHash, credentialStamp, createChallenge, verifyChallenge, resend, assertMode, expired };
