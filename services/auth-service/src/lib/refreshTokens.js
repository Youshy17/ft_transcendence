'use strict';

const crypto = require('crypto');
const redis = require('./redis');

// A refresh token is a random secret kept by the browser in an HttpOnly cookie.
// Redis only stores its SHA-256 hash, so a Redis dump cannot be replayed.
const TTL_SECONDS = Number(process.env.REFRESH_TOKEN_TTL_SECONDS) || 7 * 24 * 60 * 60;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

function keyFor(token) {
  return `auth:refresh:${crypto.createHash('sha256').update(token).digest('hex')}`;
}

function requireStore() {
  if (!redis.enabled) throw new Error('REDIS_URL is not set: refresh tokens need Redis');
}

async function issue(userId) {
  requireStore();
  const token = crypto.randomBytes(32).toString('base64url');
  await redis.client.set(keyFor(token), userId, 'EX', TTL_SECONDS);
  return token;
}

// One use only: the token is deleted as it is read (rotation).
async function consume(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null;
  requireStore();
  return redis.client.getdel(keyFor(token));
}

async function revoke(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return;
  requireStore();
  await redis.client.del(keyFor(token));
}

module.exports = { TTL_SECONDS, issue, consume, revoke };
