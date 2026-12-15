'use strict';

const { ROLES } = require('../lib/roles');

function validateRegister(req, res, next) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'invalid_email' });
  }

  if (password.length < 8) {
    return res.status(400).json({ error: 'password_too_short', minimum: 8 });
  }

  req.validated = { email, password };
  return next();
}

function validateLogin(req, res, next) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ error: 'email_and_password_required' });
  }

  req.validated = { email, password };
  return next();
}

function validateRole(req, res, next) {
  const role = typeof req.body.role === 'string' ? req.body.role : '';

  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: 'invalid_role' });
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
    return res.status(400).json({ error: 'invalid_ids', message: `Send 1 to ${MAX_IDS} account ids.` });
  }

  req.validated = { ids };
  return next();
}

module.exports = { validateRegister, validateLogin, validateRole, validateIds };
