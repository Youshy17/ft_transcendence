'use strict';

const fs = require('fs');
const jwt = require('jsonwebtoken');
const { validRoles } = require('./roles');

const algorithm = process.env.JWT_ALGORITHM || 'RS256';
if (algorithm !== 'RS256') {
  throw new Error('JWT_ALGORITHM must be RS256');
}

const publicKeyPath = process.env.JWT_PUBLIC_KEY_PATH;
const privateKeyPath = process.env.JWT_PRIVATE_KEY_PATH;
if (!publicKeyPath) throw new Error('JWT_PUBLIC_KEY_PATH must be set');
if (!privateKeyPath) throw new Error('JWT_PRIVATE_KEY_PATH must be set');

const publicKey = fs.readFileSync(publicKeyPath, 'utf8');
const privateKey = fs.readFileSync(privateKeyPath, 'utf8');
const issuer = process.env.JWT_ISSUER || 'auth-service';
const audience = process.env.JWT_AUDIENCE || 'transcendence-api';
const expiresIn = process.env.JWT_EXPIRES_IN || '15m';

// Creates a signed access token with the user's id, email and roles.
function generateAccessToken(user) {
  if (!user || !user.id || !user.email || !validRoles(user.role)) {
    throw new TypeError('user id, email, and valid roles are required to generate an access token');
  }

  return jwt.sign(
    { email: user.email, roles: user.role },
    privateKey,
    {
      algorithm: 'RS256',
      subject: user.id,
      issuer,
      audience,
      expiresIn,
    }
  );
}

// Checks the signature and the expiry of an access token and returns its content.
function verifyAccessToken(token) {
  return jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
    issuer,
    audience,
  });
}

module.exports = { generateAccessToken, verifyAccessToken };
