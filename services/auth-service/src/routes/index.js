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

// Returns the account fields that can be sent to the client, with more fields for an admin.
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

// Returns the security options of the refresh cookie.
function cookieOptions(req) {
  return {
    httpOnly: true,
    secure: process.env.AUTH_INSECURE_DEV_COOKIE === 'true' && process.env.NODE_ENV !== 'production' ? req.secure : true,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };
}

// Deletes the refresh cookie from the browser.
function clearRefreshCookie(req, res) {
  res.clearCookie(REFRESH_COOKIE, cookieOptions(req));
}

// Sets the refresh cookie and answers with a new access token.
function sendSession(req, res, user, refreshToken) {
  const accessToken = generateAccessToken(user);
  const claims = require('jsonwebtoken').decode(accessToken);
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions(req), maxAge: refreshTokens.TTL_SECONDS * 1000 });
  return res.json({ accessToken, tokenType: 'Bearer', expiresIn: claims.exp - claims.iat, user: publicUser(user) });
}

// Returns the browser and the IP address saved with a session.
function sessionMeta(req) {
  return { userAgent: req.get('user-agent') || '', ip: req.ip || '' };
}

// Publishes an auth event to RabbitMQ, without failing the request if RabbitMQ is down.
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

// GET /ping: shows that the service is running.
router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// POST /register: creates an account and sends the email confirmation code.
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

// POST /login: checks the password, then opens a session or asks for an emailed code.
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

// Returns the options of the temporary cookie used during the Google login.
function oauthCookieOptions(req) {
  return { ...cookieOptions(req), sameSite: 'lax', path: `${REFRESH_COOKIE_PATH}/oauth/google` };
}

// Stops the browser from caching or sharing the Google login URLs.
function oauthHeaders(res) {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
}

// GET /oauth/google: sends the user to Google to log in or to link an account.
router.get('/oauth/google', async (req, res, next) => {
  oauthHeaders(res);
  try {
    let linkProof = null;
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

// GET /oauth/google/callback: finishes the Google login and opens a session or starts the 2FA step.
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
      return res.redirect(302, `/login/2fa?${new URLSearchParams({ challengeId: result.challenge.challengeId, returnTo })}`);
    }
    res.cookie(REFRESH_COOKIE, result.token, { ...cookieOptions(req), maxAge: refreshTokens.TTL_SECONDS * 1000 });
    return res.redirect(302, `/auth/callback?${new URLSearchParams({ returnTo })}`);
  } catch (error) {
    const codes = ['oauth_email_unverified', 'oauth_link_required', 'account_disabled', 'dependency_unavailable'];
    const code = codes.includes(error.code) ? error.code : 'oauth_failed';
    req.log?.warn({ code }, 'Google sign-in not completed');
    return res.redirect(302, `/login?${new URLSearchParams({ error: code })}`);
  }
});

// POST /refresh: renews the session and returns a new access token, or nulls if there is no session.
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
      return res.json({ accessToken: null, tokenType: null, expiresIn: null, user: null });
    }
    return next(error);
  }
});

// GET /me: returns the account of the logged-in user.
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.auth.user) });
});

// POST /logout: closes the current session.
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

// POST /logout-all: closes all the sessions of the user.
router.post('/logout-all', requireAuth, async (req, res, next) => {
  try {
    await authStore.withAccount(req.auth.user.id, (user) => refreshTokens.revokeAllSessions(user.id));
    clearRefreshCookie(req, res);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

// PUT /me/password: changes the password and closes the other sessions.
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

// GET /users?ids=a,b: returns several accounts to an admin.
router.get('/users', requireAuth, requireRole('admin'), validateIds, async (req, res, next) => {
  try {
    const users = await authStore.findByIds(req.validated.ids);
    return res.json({ items: users.map((user) => publicUser(user, true)) });
  } catch (error) {
    return next(error);
  }
});

// GET /users/:userId: returns one account to an admin.
router.get('/users/:userId', requireAuth, requireRole('admin'), validateUserId, async (req, res, next) => {
  try {
    const user = await authStore.findById(req.params.userId);
    if (!user) throw new AppError(404, 'user_not_found', 'Account not found.');
    return res.json({ user: publicUser(user, true) });
  } catch (error) {
    return next(error);
  }
});

// POST /register/verify: confirms the email with the code and logs the user in.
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

// POST /register/resend-code: sends a new email confirmation code.
router.post('/register/resend-code', validateResend, async (req, res, next) => {
  try {
    await twoFactor.resend(req.validated.challengeId);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

// POST /login/2fa: finishes the login with the 2FA code.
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

// POST /login/2fa/resend: sends a new 2FA login code.
router.post('/login/2fa/resend', validateResend, async (req, res, next) => {
  try {
    await twoFactor.resend(req.validated.challengeId);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

for (const purpose of ['enable', 'disable']) {
  // POST /2fa/enable and /2fa/disable: sends a code to confirm the change.
  router.post(`/2fa/${purpose}`, requireAuth, async (req, res, next) => {
    try {
      const user = req.auth.user;
      twoFactor.assertMode(user, purpose);
      return res.json(await twoFactor.createChallenge(user, purpose));
    } catch (error) {
      return next(error);
    }
  });

  // POST /2fa/enable/confirm and /2fa/disable/confirm: turns 2FA on or off after checking the code.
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
