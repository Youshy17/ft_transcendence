'use strict';

const jwt = require('jsonwebtoken');
const authStore = require('../lib/authStore');

const JWT_SECRET = process.env.JWT_SECRET || 'development-only-secret-change-me';

function getBearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2) return null;
  if (parts[0].toLowerCase() !== 'bearer') return null;

  return parts[1];
}

function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ error: 'unauthorized' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    Promise.resolve(authStore.findById(payload.sub))
      .then((user) => {
        if (!user) return res.status(401).json({ error: 'unauthorized' });
        req.auth = { user, payload };
        return next();
      })
      .catch(() => res.status(500).json({ error: 'database_error' }));
  } catch (_error) {
    return res.status(401).json({ error: 'invalid_or_expired_token' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const user = req.auth && req.auth.user;

    if (!user) return res.status(401).json({ error: 'unauthorized' });
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({ error: 'forbidden' });
    }

    return next();
  };
}

module.exports = { requireAuth, requireRole, getBearerToken };
