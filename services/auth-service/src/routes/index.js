'use strict';
const { Router } = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const authStore = require('../lib/authStore');
const { parseCookies } = require('../lib/cookies');
const rabbit = require('../lib/rabbit');
const { generateAccessToken } = require('../lib/jwt');
const refreshTokens = require('../lib/refreshTokens');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateRegister, validateLogin, validateRole, validateIds } = require('../middleware/validate');

const router = Router();

// The refresh cookie is only ever sent back to the auth routes.
const REFRESH_COOKIE = 'ft_refresh';
const REFRESH_COOKIE_PATH = process.env.ROUTE_PREFIX || '/api/auth';

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function cookieOptions(req) {
  return {
    httpOnly: true,
    secure: req.secure || process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };
}

function clearRefreshCookie(req, res) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions(req));
}

// Answers { accessToken, user } and sets a new refresh cookie.
async function sendSession(req, res, user) {
  const accessToken = generateAccessToken(user);

  try {
    const refreshToken = await refreshTokens.issue(user.id);
    res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions(req), maxAge: refreshTokens.TTL_SECONDS * 1000 });
  } catch (error) {
    // Login still works without Redis; the session just will not survive a page reload.
    req.log.warn({ err: error }, 'refresh token not issued');
  }

  return res.json({ accessToken, user: publicUser(user) });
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

    return await sendSession(req, res, user);
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/refresh
// Uses the HttpOnly refresh cookie. Each refresh token works once and is replaced.
router.post('/refresh', async (req, res, next) => {
  try {
    const token = parseCookies(req.get('cookie'))[REFRESH_COOKIE];
    if (!token) return res.status(401).json({ error: 'missing_refresh_token' });

    let userId;
    try {
      userId = await refreshTokens.consume(token);
    } catch (error) {
      req.log.error({ err: error }, 'refresh token store unavailable');
      return res.status(503).json({ error: 'session_store_unavailable' });
    }

    const user = userId ? await authStore.findById(userId) : null;
    if (!user) {
      clearRefreshCookie(req, res);
      return res.status(401).json({ error: 'invalid_refresh_token' });
    }

    return await sendSession(req, res, user);
  } catch (error) {
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.auth.user) });
});

// POST <ROUTE_PREFIX>/logout
// Works without an access token (it may already have expired): the refresh cookie is revoked.
router.post('/logout', async (req, res) => {
  const token = parseCookies(req.get('cookie'))[REFRESH_COOKIE];
  if (token) {
    try {
      await refreshTokens.revoke(token);
    } catch (error) {
      req.log.warn({ err: error }, 'refresh token not revoked');
    }
  }
  clearRefreshCookie(req, res);
  res.json({ success: true, message: 'logged_out' });
});

// GET <ROUTE_PREFIX>/users?ids=a,b (admin): the accounts' email and role, for the admin users page.
// Unknown ids are left out.
router.get('/users', requireAuth, requireRole('admin'), validateIds, async (req, res, next) => {
  try {
    const users = await authStore.findByIds(req.validated.ids);
    return res.json({ items: users.map(publicUser) });
  } catch (error) {
    return next(error);
  }
});

// Tells user-service (queue users.auth_events) to update its copy of the roles.
// Best effort: the role is already saved, and the next token carries it anyway.
function publishRoleChanged(req, user) {
  try {
    rabbit.publish('auth.user_role_changed', {
      eventId: crypto.randomUUID(),
      v: 1,
      occurredAt: new Date().toISOString(),
      actorId: req.auth.user.id,
      userId: user.id,
      role: [user.role],
    });
  } catch (error) {
    req.log.warn({ err: error, userId: user.id }, 'auth.user_role_changed not published');
  }
}

// POST <ROUTE_PREFIX>/users/:userId/role
router.post(
  '/users/:userId/role',
  requireAuth,
  requireRole('admin'),
  validateRole,
  async (req, res, next) => {
    try {
      const user = await authStore.setRole(req.params.userId, req.validated.role);
      if (!user) return res.status(404).json({ error: 'user_not_found' });

      if (rabbit.enabled) publishRoleChanged(req, user);
      return res.json({ user: publicUser(user) });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
