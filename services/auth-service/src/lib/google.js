'use strict';

const crypto = require('node:crypto');
const refreshTokens = require('./refreshTokens');
const { AppError, dependency } = require('./errors');

const TTL = 600;
const COOKIE = 'ft_oauth';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const random = () => crypto.randomBytes(32).toString('base64url');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const validSecret = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const failed = () => new AppError(400, 'oauth_failed', 'Google sign-in failed.');

function config() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  let publicUrl;
  try { publicUrl = new URL(process.env.PUBLIC_URL); } catch (_error) { throw dependency('google'); }
  const localHttp = process.env.NODE_ENV !== 'production' && process.env.AUTH_INSECURE_DEV_COOKIE === 'true' && publicUrl.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(publicUrl.hostname);
  if (!clientId || !clientSecret || (publicUrl.protocol !== 'https:' && !localHttp) || publicUrl.username || publicUrl.password || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) throw dependency('google');
  const prefix = process.env.ROUTE_PREFIX || '/api/auth';
  return { clientId, clientSecret, redirectUri: `${publicUrl.origin}${prefix}/oauth/google/callback`, origin: publicUrl.origin };
}

// Only relative frontend paths; never redirect to an external site.
function safeReturnTo(value) {
  if (typeof value !== 'string' || value.length > 1024 || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x20\x7f]/.test(value)) return '/';
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(decoded)) return '/';
    const url = new URL(value, 'https://local.invalid');
    if (url.origin !== 'https://local.invalid' || url.pathname.startsWith('//')) return '/';
    const result = url.pathname + url.search + url.hash;
    // Reject ambiguous encoded path separators at the start of normalized paths.
    if (decodeURIComponent(result).startsWith('//')) return '/';
    return result;
  } catch (_error) { return '/'; }
}

async function start(returnTo, linkProof = null) {
  const settings = config();
  const state = random();
  const browser = random();
  const codeVerifier = random();
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const saved = JSON.stringify({ codeVerifier, returnTo: safeReturnTo(returnTo), browserHash: hash(browser), linkProof });
  await refreshTokens.call(client => client.set(`auth:oauth:${state}`, saved, 'EX', TTL));
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({ client_id: settings.clientId, redirect_uri: settings.redirectUri,
    response_type: 'code', scope: 'openid email', state, code_challenge: codeChallenge,
    code_challenge_method: 'S256', prompt: 'select_account' }).toString();
  return { url: url.toString(), browser };
}

// Verify the initiating browser and consume the state in one Redis operation.
const CONSUME = `
local raw=redis.call('GET',KEYS[1]); if not raw then return nil end
local data=cjson.decode(raw); if data.browserHash~=ARGV[1] then return nil end
redis.call('DEL',KEYS[1]); return raw`;
async function consume(state, browser) {
  if (!validSecret(state) || !validSecret(browser)) throw failed();
  const raw = await refreshTokens.call(client => client.eval(CONSUME, 1, `auth:oauth:${state}`, hash(browser)));
  if (!raw) throw failed();
  return JSON.parse(raw);
}

async function googleJson(url, options) {
  let response;
  try {
    response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(5000) });
  } catch (_error) { throw dependency('google'); }
  if (response.status >= 500 || response.status === 429) throw dependency('google');
  if (!response.ok) throw failed();
  try { return await response.json(); } catch (_error) { throw dependency('google'); }
}

// The code is exchanged on the backend only. The Google token is used only
// for the HTTPS UserInfo request, never accepted from the browser or persisted.
async function identity(code, codeVerifier) {
  if (typeof code !== 'string' || !code || code.length > 4096 || !validSecret(codeVerifier)) throw failed();
  const settings = config();
  const tokens = await googleJson(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: settings.clientId, client_secret: settings.clientSecret,
      redirect_uri: settings.redirectUri, grant_type: 'authorization_code', code_verifier: codeVerifier }),
  });
  if (typeof tokens.access_token !== 'string' || !tokens.access_token || /[\r\n]/.test(tokens.access_token)) throw failed();
  const profile = await googleJson(USERINFO_URL, { headers: { authorization: `Bearer ${tokens.access_token}` } });
  if (profile.email_verified !== true) throw new AppError(400, 'oauth_email_unverified', 'Google email is not verified.');
  if (typeof profile.sub !== 'string' || !profile.sub || profile.sub.length > 255 || typeof profile.email !== 'string' || profile.email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)) throw failed();
  return { googleId: profile.sub, email: profile.email.trim().toLowerCase() };
}

module.exports = { TTL, COOKIE, config, safeReturnTo, start, consume, identity, failed };
