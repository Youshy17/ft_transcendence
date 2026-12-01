'use strict';
const { Router } = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const authStore = require('../lib/authStore');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRegister, validateLogin, validateRole } = require('../middleware/validate');

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// POST <ROUTE_PREFIX>/register
router.post('/register', validateRegister, async (req, res, next) => {
  try {
    const { email, password } = req.validated;

    if (await authStore.findByEmail(email)) {
      return res.status(409).json({ error: 'email_already_registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
      user = await authStore.createUser({ email, passwordHash });
    } catch (error) {
      if (error.code === 'EMAIL_EXISTS') {
        return res.status(409).json({ error: 'email_already_registered' });
      }
      throw error;
    }

    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/login
router.post('/login', validateLogin, async (req, res, next) => {
  try {
    const { email, password } = req.validated;
    const user = await authStore.findByEmail(email);

    if (!user) return res.status(401).json({ error: 'invalid_credentials' });

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) return res.status(401).json({ error: 'invalid_credentials' });

    const accessToken = jwt.sign(
      { email: user.email, role: user.role },
      JWT_SECRET,
      { subject: user.id, expiresIn: JWT_EXPIRES_IN }
    );

    return res.json({
      accessToken,
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.auth.user) });
});

// POST <ROUTE_PREFIX>/logout
router.post('/logout', requireAuth, (_req, res) => {
  res.json({ success: true, message: 'logged_out' });
});

// POST <ROUTE_PREFIX>/users/:userId/role
router.post(
  '/users/:userId/role',
  requireAuth,
  requireRole('admin'),
  validateRole,
  async (req, res) => {
    const user = await authStore.setRole(req.params.userId, req.validated.role);
    if (!user) return res.status(404).json({ error: 'user_not_found' });

    return res.json({ user: publicUser(user) });
  }
);

module.exports = router;