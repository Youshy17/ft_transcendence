'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

// Only VERIFIES access tokens with auth-service's public key (same rules as match-service).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let publicKey = null;

function isUUID(value) {
  return typeof value === 'string' && UUID.test(value);
}

function initialize() {
  if (!process.env.JWT_PUBLIC_KEY_PATH) throw new Error('JWT_PUBLIC_KEY_PATH must be set');
  publicKey = crypto.createPublicKey(fs.readFileSync(process.env.JWT_PUBLIC_KEY_PATH));
}

// Returns the token's payload with `sub` in lower case. Throws on any problem.
function verifyAccessToken(token) {
  if (!publicKey) initialize();
  const payload = jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
    issuer: process.env.JWT_ISSUER || 'auth-service',
    audience: process.env.JWT_AUDIENCE || 'transcendence-api',
  });
  if (!isUUID(payload.sub) || !Number.isFinite(payload.exp)) throw new Error('Invalid token claims');
  return { ...payload, sub: payload.sub.toLowerCase() };
}

module.exports = { isUUID, verifyAccessToken };
