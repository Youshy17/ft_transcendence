'use strict';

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

  if (!['user', 'moderator', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'invalid_role' });
  }

  req.validated = { role };
  return next();
}

module.exports = { validateRegister, validateLogin, validateRole };
