'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { isUUID } = require('../middleware/validate');

let publicKey = null;

// Loads the public key of auth-service, used to check the tokens.
function initialize() {
  if (!process.env.JWT_PUBLIC_KEY_PATH) {
    throw new Error('JWT_PUBLIC_KEY_PATH must be set');
  }
  publicKey = crypto.createPublicKey(fs.readFileSync(process.env.JWT_PUBLIC_KEY_PATH));
  if (publicKey.asymmetricKeyType !== 'rsa' || publicKey.asymmetricKeyDetails.modulusLength < 2048) {
    throw new Error('Expected RSA public key of at least 2048 bits');
  }
}

// Checks the signature, the dates and the content of an access token, and returns its content.
function verifyAccessToken(token) {
  if (!publicKey) {
    initialize();
  }

  const payload = jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
    issuer: process.env.JWT_ISSUER || 'auth-service',
    audience: process.env.JWT_AUDIENCE || 'transcendence-api',
  });

  const rolesOk =
    Array.isArray(payload.roles) &&
    payload.roles.every((r) => {
      return typeof r === 'string';
    });
  if (!isUUID(payload.sub) || !rolesOk || !Number.isFinite(payload.exp)) {
    throw new Error('Invalid token claims');
  }
  return { ...payload, sub: payload.sub.toLowerCase() };
}

module.exports = { initialize, verifyAccessToken };
