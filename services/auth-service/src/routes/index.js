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
const { validateRegister, validateLogin, validateIds, validateUserId, validatePassword, validateChallenge, validateResend, loginRateLimit } = require('../middleware/validate');
const { AppError } = require('../lib/errors');
const twoFactor = require('../lib/twoFactor');
const google = require('../lib/google');

const router = Router();


const REFRESH_COOKIE = 'ft_refresh';
const REFRESH_COOKIE_PATH = process.env.ROUTE_PREFIX || '/api/auth';

function publicUser(user, admin = false) {
  return {
    id: user.id,
    email: user.email,
    roles: user.role,
    twoFactorEnabled: user.twoFactorEnabled,
    emailVerified: Boolean(user.emailVerifiedAt),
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

// Best-effort publisher confirms delivery to the broker. Publish after commit.
async function publishAuthEvent(req, key, user, actorId, data) {
  if (!rabbit.enabled) return;
  try {
    await rabbit.publish(key, {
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

    // The account exists but cannot log in until the emailed code is confirmed.
    // If the mail fails, the user can retry with POST /register/resend-code (login sends a new one).
    let verification = null;
    try {
      verification = await twoFactor.createChallenge(user, 'verify_email', sessionMeta(req));
    } catch (error) {
      req.log?.warn({ err: error }, 'verification mail not sent');
    }
    return res.status(201).json({ user: publicUser(user), verificationRequired: true, ...(verification || {}) });
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/login
router.post('/login', loginRateLimit, validateLogin, async (req, res, next) => {
  try {
    const { email, password } = req.validated;
    const user = await authStore.findByEmail(email);

    if (!user || !user.passwordHash) 
      throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) 
      throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');

    const result = await authStore.withAccount(user.id, async (current, transaction) => {
      if (current.passwordHash !== user.passwordHash) 
        throw new AppError(401, 'invalid_credentials', 'Invalid email or password.');
      if (!current.emailVerifiedAt) {
        // Send a fresh code so the frontend can show the verify screen directly.
        const challenge = await twoFactor.createChallenge(current, 'verify_email', sessionMeta(req));
        throw new AppError(403, 'email_not_verified', 'Confirm your email first.', challenge);
      }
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

// Google OAuth uses the same account, session and 2FA logic as password login.
// The temporary browser cookie must be Lax (Google redirects from another site).
function oauthCookieOptions(req) {
  return { ...cookieOptions(req), sameSite: 'lax', path: `${REFRESH_COOKIE_PATH}/oauth/google` };
}

function oauthHeaders(res) {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
}

router.get('/oauth/google', async (req, res, next) => {
  oauthHeaders(res);
  try {
    let linkProof = null;
    // Linking is explicit and requires an already authenticated browser session.
    if (req.query.link === '1') {
      const token = parseCookies(req.get('cookie'))[REFRESH_COOKIE];
      linkProof = await refreshTokens.sessionProof(token);
      await authStore.withAccount(linkProof.userId, async () => {});
    }
    const flow = await google.start(req.query.returnTo, linkProof);
    res.cookie(google.COOKIE, flow.browser, { ...oauthCookieOptions(req), maxAge: google.TTL * 1000 });
    return res.redirect(302, flow.url);
  } catch (error) {
    return next(error);
  }
});

router.get('/oauth/google/callback', async (req, res) => {
  oauthHeaders(res);
  const browser = parseCookies(req.get('cookie'))[google.COOKIE];
  res.clearCookie(google.COOKIE, oauthCookieOptions(req));
  try {
    const flow = await google.consume(req.query.state, browser);
    if (req.query.error !== undefined) throw google.failed();
    const profile = await google.identity(req.query.code, flow.codeVerifier);
    const account = await authStore.findOrCreateGoogle(profile, flow.linkProof, refreshTokens.validSessionProof);
    if (account.created) {
      await publishAuthEvent(req, 'auth.user_registered', account.user, account.user.id, { email: account.user.email, provider: 'google' });
    }
    const result = await authStore.withAccount(account.user.id, async (current, transaction) => {
      if (current.googleId !== profile.googleId) throw google.failed();
      if (current.twoFactorEnabled) {
        const challenge = await twoFactor.createChallenge(current, 'login', sessionMeta(req));
        return { challenge };
      }
      const token = await refreshTokens.issue(current.id, sessionMeta(req));
      await current.update({ lastLoginAt: new Date() }, { transaction });
      return { token };
    });
    const returnTo = google.safeReturnTo(flow.returnTo);
    if (result.challenge) {
      // The existing POST /login/2fa endpoint completes this login.
      return res.redirect(302, `/login/2fa?${new URLSearchParams({ challengeId: result.challenge.challengeId, returnTo })}`);
    }
    res.cookie(REFRESH_COOKIE, result.token, { ...cookieOptions(req), maxAge: refreshTokens.TTL_SECONDS * 1000 });
    // Frontend callback calls POST /api/auth/refresh to obtain the platform JWT.
    return res.redirect(302, `/auth/callback?${new URLSearchParams({ returnTo })}`);
  } catch (error) {
    const codes = ['oauth_email_unverified', 'oauth_link_required', 'account_disabled', 'dependency_unavailable'];
    const code = codes.includes(error.code) ? error.code : 'oauth_failed';
    req.log?.warn({ code }, 'Google sign-in not completed');
    return res.redirect(302, `/login?${new URLSearchParams({ error: code })}`);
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
    // "No session" is a normal state (logged out, cookie expired), not an error:
    // answer 200 with nulls so Chrome does not print a red 401 on every page load.
    if (['invalid_refresh_token', 'account_disabled', 'user_not_found'].includes(error.code)) {
      clearRefreshCookie(req, res);
      return res.json({ accessToken: null, tokenType: null, expiresIn: null, user: null });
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
        if (!currentPassword)
          throw new AppError(400, 'current_password_required', 'Current password is required.');
        if (!await bcrypt.compare(currentPassword, account.passwordHash)) 
          throw new AppError(401, 'invalid_credentials', 'Invalid credentials.');
      }
      account.passwordHash = await bcrypt.hash(newPassword, 12);
      await account.save({ transaction });
      await refreshTokens.revokeOtherSessions(account.id, token);
      return account;
    });
    await publishAuthEvent(req, 'auth.password_changed', user, user.id, {});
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

// Confirm the registration code: marks the email verified and logs the user in.
router.post('/register/verify', validateChallenge, async (req, res, next) => {
  try {
    const { challengeId, code } = req.validated;
    const challenge = await twoFactor.verifyChallenge(challengeId, code, 'verify_email');
    const result = await authStore.withAccount(challenge.userId, async (user, transaction) => {
      if (twoFactor.credentialStamp(user) !== challenge.credentialStamp) throw twoFactor.expired();
      const first = !user.emailVerifiedAt;
      await user.update({ emailVerifiedAt: user.emailVerifiedAt || new Date(), lastLoginAt: new Date() }, { transaction });
      const token = await refreshTokens.issue(user.id, challenge.meta);
      return { user, token, first };
    });
    if (result.first) {
      await publishAuthEvent(req, 'auth.user_registered', result.user, result.user.id, { email: result.user.email, provider: 'password' });
    }
    return sendSession(req, res, result.user, result.token);
  } catch (error) {
    return next(error);
  }
});

router.post('/register/resend-code', validateResend, async (req, res, next) => {
  try {
    await twoFactor.resend(req.validated.challengeId);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

// Finish a password or Google login only after the one-time email challenge is verified.
router.post('/login/2fa', validateChallenge, async (req, res, next) => {
  try {
    const { challengeId, code } = req.validated;
    const challenge = await twoFactor.verifyChallenge(challengeId, code, 'login');
    const result = await authStore.withAccount(challenge.userId, async (user, transaction) => {
      if (!user.twoFactorEnabled || twoFactor.credentialStamp(user) !== challenge.credentialStamp)
        throw twoFactor.expired();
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
      await publishAuthEvent(req, 'auth.two_factor_changed', user, user.id, { enabled: user.twoFactorEnabled });
      return res.json({ twoFactorEnabled: user.twoFactorEnabled });
    } catch (error) {
      return next(error);
    }
  });
}

module.exports = router;
