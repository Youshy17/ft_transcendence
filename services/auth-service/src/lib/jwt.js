'use strict';

const fs = require('fs');
const jwt = require('jsonwebtoken');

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

function generateAccessToken(user) {
  if (!user || !user.id || !user.email || !user.role) {
    throw new TypeError('user id, email, and role are required to generate an access token');
  }

  // `role` is what user-service and competition-service read; `roles` is what the frontend reads.
  // Both carry the same one-item list.
  return jwt.sign(
    { email: user.email, role: [user.role], roles: [user.role] },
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

function verifyAccessToken(token) {
  return jwt.verify(token, publicKey, {
    algorithms: ['RS256'],
    issuer,
    audience,
  });
}

module.exports = { generateAccessToken, verifyAccessToken };
      