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
const { validateRegister, validateLogin, validateRole, validateIds, validateUserId, validatePassword, validateChallenge, validateResend, loginRateLimit } = require('../middleware/validate');
const { AppError } = require('../lib/errors');
const twoFactor = require('../lib/twoFactor');

const router = Router();

// The refresh cookie is only ever sent back to the auth routes.
const REFRESH_COOKIE = 'ft_refresh';
const REFRESH_COOKIE_PATH = process.env.ROUTE_PREFIX || '/api/auth';

function publicUser(user, admin = false) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    twoFactorEnabled: user.twoFactorEnabled,
    hasPassword: Boolean(user.passwordHash),
    googleLinked: Boolean(user.googleId),
    createdAt: user.createdAt,
    ...(admin ? { disabledAt: user.disabledAt, lastLoginAt: user.lastLoginAt } : {}),
  };
}

function cookieOptions(req) {
  return {
    httpOnly: true,
    secure: process.env.AUTH_INSECURE_DEV_COOKIE === 'true' && process.env.NODE_ENV !== 'production' ? req.secure : true,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };
}

function clearRefreshCookie(req, res) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions(req));
}

// Answers the token response and sets the refresh cookie.
function sendSession(req, res, user, refreshToken) {
  const accessToken = generateAccessToken(user);
  const claims = require('jsonwebtoken').decode(accessToken);
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions(req), maxAge: refreshTokens.TTL_SECONDS * 1000 });
  return res.json({ accessToken, tokenType: 'Bearer', expiresIn: claims.exp - claims.iat, user: publicUser(user) });
}

function sessionMeta(req) {
  return { userAgent: req.get('user-agent') || '', ip: req.ip || '' };
}

// The existing publisher remains best effort. Publish only after the write succeeds.
function publishAuthEvent(req, key, user, actorId, data) {
  if (!rabbit.enabled) return;
  try {
    rabbit.publish(key, {
      eventId: crypto.randomUUID(),
      v: 1,
      occurredAt: new Date().toISOString(),
      actorId,
      notify: [user.id],
      userId: user.id,
      ...data,
    });
  } catch (_error) {
    req.log?.warn({ routingKey: key }, 'auth event not published');
  }
}

router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// POST <ROUTE_PREFIX>/register
router.post('/register', validateRegister, async (req, res, next) => {
  try {
    const { email, password } = req.validated;

    if (await authStore.findByEmail(email)) {
      throw new AppError(409, 'email_already_registered', 'Email already registered.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
      user = await authStore.createUser({ email, passwordHash });
    } catch (error) {
      if (error.code === 'EMAIL_EXISTS') {
        throw new AppError(409, 'email_already_registered', 'Email already registered.');
      }
      throw error;
    }

    publishAuthEvent(req, 'auth.user_registered', user, user.id, { email: user.email, provider: 'password' });
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/login
router.post('/login', loginRateLimit, validateLogin, async (req, res, next) => {
  try {
    const { email, password } = req.validated;
    const user = await authStore.findByEmail(email);

    if (!user || !user.passwordHash) throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');

    const result = await authStore.withAccount(user.id, async (current, transaction) => {
      if (current.passwordHash !== user.passwordHash) throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');
      if (current.twoFactorEnabled) {
        const challenge = await twoFactor.createChallenge(current, 'login', sessionMeta(req));
        return { challenge };
      }
      const token = await refreshTokens.issue(current.id, sessionMeta(req));
      await current.update({ lastLoginAt: new Date() }, { transaction });
      return { user: current, token };
    });
    if (result.challenge) return res.json({ twoFactorRequired: true, ...result.challenge });
    return sendSession(req, res, result.user, result.token);
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/refresh
// Uses the HttpOnly cookie; rotation preserves the session UUID.
router.post('/refresh', async (req, res, next) => {
  try {
    const token = parseCookies(req.get('cookie'))[REFRESH_COOKIE];
    const userId = await refreshTokens.ownerOf(token);
    const result = await authStore.withAccount(userId, async (user) => {
      const newToken = await refreshTokens.refreshSession(user.id, token);
      return { user, token: newToken };
    });
    return sendSession(req, res, result.user, result.token);
  } catch (error) {
    if (['invalid_refresh_token', 'account_disabled', 'user_not_found'].includes(error.code)) {
      clearRefreshCookie(req, res);
      return next(refreshTokens.invalidRefresh());
    }
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.auth.user) });
});

// POST <ROUTE_PREFIX>/logout
// Works without an access token (it may already have expired): the refresh cookie is revoked.
router.post('/logout', async (req, res, next) => {
  try {
    const token = parseCookies(req.get('cookie'))[REFRESH_COOKIE];
    await refreshTokens.revoke(token);
    clearRefreshCookie(req, res);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.post('/logout-all', requireAuth, async (req, res, next) => {
  try {
    await authStore.withAccount(req.auth.user.id, (user) => refreshTokens.revokeAllSessions(user.id));
    clearRefreshCookie(req, res);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

// Change the password and revoke other sessions.
router.put('/me/password', requireAuth, validatePassword, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.validated;
    const token = parseCookies(req.get('cookie'))[REFRESH_COOKIE];
    const user = await authStore.withAccount(req.auth.user.id, async (account, transaction) => {
      if (account.passwordHash) {
        if (!currentPassword) throw new AppError(400, 'current_password_required', 'Current password is required.');
        if (!await bcrypt.compare(currentPassword, account.passwordHash)) throw new AppError(401, 'invalid_credentials', 'Invalid credentials.');
      }
      account.passwordHash = await bcrypt.hash(newPassword, 12);
      await account.save({ transaction });
      await refreshTokens.revokeOtherSessions(account.id, token);
      return account;
    });
    publishAuthEvent(req, 'auth.password_changed', user, user.id, {});
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/users?ids=a,b (admin): the accounts' email and role, for the admin users page.
// Unknown ids are left out.
router.get('/users', requireAuth, requireRole('admin'), validateIds, async (req, res, next) => {
  try {
    const users = await authStore.findByIds(req.validated.ids);
    return res.json({ items: users.map((user) => publicUser(user, true)) });
  } catch (error) {
    return next(error);
  }
});

// GET a single account (admin only).
router.get('/users/:userId', requireAuth, requireRole('admin'), validateUserId, async (req, res, next) => {
  try {
    const user = await authStore.findById(req.params.userId);
    if (!user) throw new AppError(404, 'user_not_found', 'Account not found.');
    return res.json({ user: publicUser(user, true) });
  } catch (error) {
    return next(error);
  }
});

// Tells user-service to update its copy of the roles.
function publishRoleChanged(req, user) {
  publishAuthEvent(req, 'auth.user_role_changed', user, req.auth.user.id, {
    role: user.role,
    changedById: req.auth.user.id,
  });
}

// PUT <ROUTE_PREFIX>/users/:userId/role (POST kept as compatibility alias).
async function changeRole(req, res, next) {
  try {
    const user = await authStore.setRole(req.params.userId, req.validated.role, req.auth.user.id);
    if (!user) throw new AppError(404, 'user_not_found', 'Account not found.');
    if (rabbit.enabled) publishRoleChanged(req, user);
    return res.json({ user: publicUser(user, true) });
  } catch (error) {
    return next(error);
  }
}
router.put('/users/:userId/role', requireAuth, requireRole('admin'), validateUserId, validateRole, changeRole);
router.post('/users/:userId/role', requireAuth, requireRole('admin'), validateUserId, validateRole, changeRole);

// Finish a password login only after the one-time email challenge is verified.
router.post('/login/2fa', validateChallenge, async (req, res, next) => {
  try {
    const { challengeId, code } = req.validated;
    const challenge = await twoFactor.verifyChallenge(challengeId, code, 'login');
    const result = await authStore.withAccount(challenge.userId, async (user, transaction) => {
      if (!user.twoFactorEnabled || twoFactor.credentialStamp(user) !== challenge.credentialStamp) throw twoFactor.expired();
      const token = await refreshTokens.issue(user.id, challenge.meta);
      await user.update({ lastLoginAt: new Date() }, { transaction });
      return { user, token };
    });
    return sendSession(req, res, result.user, result.token);
  } catch (error) {
    return next(error);
  }
});

router.post('/login/2fa/resend', validateResend, async (req, res, next) => {
  try {
    await twoFactor.resend(req.validated.challengeId);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

// Enabling and disabling use separate purpose-bound challenges.
for (const purpose of ['enable', 'disable']) {
  router.post(`/2fa/${purpose}`, requireAuth, async (req, res, next) => {
    try {
      const user = req.auth.user;
      twoFactor.assertMode(user, purpose);
      return res.json(await twoFactor.createChallenge(user, purpose));
    } catch (error) {
      return next(error);
    }
  });
  router.post(`/2fa/${purpose}/confirm`, requireAuth, validateChallenge, async (req, res, next) => {
    try {
      const { challengeId, code } = req.validated;
      const user = await authStore.withAccount(req.auth.user.id, async (account, transaction) => {
        twoFactor.assertMode(account, purpose);
        const challenge = await twoFactor.verifyChallenge(challengeId, code, purpose, account.id);
        if (twoFactor.credentialStamp(account) !== challenge.credentialStamp) throw twoFactor.expired();
        account.twoFactorEnabled = purpose === 'enable';
        await account.save({ transaction });
        return account;
      });
      publishAuthEvent(req, 'auth.two_factor_changed', user, user.id, { enabled: user.twoFactorEnabled });
      return res.json({ twoFactorEnabled: user.twoFactorEnabled });
    } catch (error) {
      return next(error);
    }
  });
}

module.exports = router;
