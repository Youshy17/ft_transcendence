'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { isUUID } = require('../middleware/validate');
let key;
function initialize() {
  if (!process.env.JWT_PUBLIC_KEY_PATH) throw new Error('JWT_PUBLIC_KEY_PATH must be set');
  key = crypto.createPublicKey(fs.readFileSync(process.env.JWT_PUBLIC_KEY_PATH));
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 2048) throw new Error('Expected RSA public key of at least 2048 bits');
}
function verifyAccessToken(token) {
  if (!key) initialize();
  const p = jwt.verify(token, key, {
    algorithms: ['RS256'], issuer: process.env.JWT_ISSUER || 'auth-service',
    audience: process.env.JWT_AUDIENCE || 'transcendence-api',
  });
  if (!p || !isUUID(p.sub) || !Array.isArray(p.roles) || !p.roles.every(r => typeof r === 'string') || !Number.isFinite(p.exp)) throw new Error('Invalid token claims');
  return { ...p, sub: p.sub.toLowerCase() };
}
module.exports = { initialize, verifyAccessToken };
