'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const redis = require('./redis');
const { AppError, dependency } = require('./errors');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ttlRaw = process.env.REFRESH_TOKEN_TTL || (process.env.REFRESH_TOKEN_TTL_SECONDS ? `${process.env.REFRESH_TOKEN_TTL_SECONDS}s` : '7d');
const m = /^(\d+)([smhd]?)$/.exec(ttlRaw);
const TTL_SECONDS = m ? Number(m[1])*({'':1,s:1,m:60,h:3600,d:86400}[m[2]]) : 0;
if (!Number.isSafeInteger(TTL_SECONDS)||TTL_SECONDS<=0) throw Error('Invalid REFRESH_TOKEN_TTL');
const GRACE = 30000;

// Derives a different secret key for each use.
function keyForPurpose(purpose) {
  const key = process.env.AUTH_STATE_SECRET || fs.readFileSync(process.env.JWT_PRIVATE_KEY_PATH);
  return crypto.createHmac('sha256',key).update(`ft-auth:${purpose}:v1`).digest();
}

// Returns the SHA-256 hash of a token.
const hash=token=>crypto.createHash('sha256').update(token).digest('hex');

// Checks the format of a refresh token and returns its session id, or null if it is wrong.
function parse(token) { if(typeof token!=='string')return null; const [id,secret,...rest]=token.split('.');return !rest.length&&UUID.test(id||'')&&/^[A-Za-z0-9_-]{43}$/.test(secret||'') ? {id:id.toLowerCase(),token} : null; }

// Returns the Redis key of a session.
const session=(u,s)=>`auth:session:${u}:${s}`;

// Returns the Redis key of the list of a user's sessions.
const index=u=>`auth:sessions:${u}`;

// Returns the Redis key that stores the owner of a session.
const lookup=s=>`auth:session-owner:${s}`;

// Builds the error used when a refresh token is not valid.
function invalidRefresh(){return new AppError(401,'invalid_refresh_token','Invalid refresh token.');}

// Runs a Redis operation and turns a failure into a 503 error.
async function call(fn) { if(!redis.client) throw dependency('redis');try{return await fn(redis.client);}catch(e){if(e instanceof AppError)throw e;throw dependency('redis');} }

// Lua script that saves a new session and cleans the expired ones from the user's list.
const CREATE=`
redis.call('HSET',KEYS[1],'refreshTokenHash',ARGV[1],'previousHash','','rotatedAt','0','userAgent',ARGV[2],'ip',ARGV[3],'createdAt',ARGV[4])
redis.call('EXPIRE',KEYS[1],ARGV[5]); redis.call('SET',KEYS[2],ARGV[6],'EX',ARGV[5]);
local ids=redis.call('SMEMBERS',KEYS[3]); for _,id in ipairs(ids) do if redis.call('EXISTS','auth:session:'..ARGV[6]..':'..id)==0 then redis.call('SREM',KEYS[3],id) end end
redis.call('SADD',KEYS[3],ARGV[7]); redis.call('EXPIRE',KEYS[3],ARGV[5]); return 1`;

// Lua script that replaces the refresh token at most once per GRACE, accepts the previous one during that time, and closes all the sessions if an older token is reused.
const ROTATE=`
local owner=redis.call('GET',KEYS[2]); if owner~=ARGV[5] then return 'invalid' end
local current=redis.call('HGET',KEYS[1],'refreshTokenHash'); if not current then return 'invalid' end
local time=redis.call('TIME'); local now=tonumber(time[1])*1000+math.floor(tonumber(time[2])/1000)
local previous=redis.call('HGET',KEYS[1],'previousHash'); local rotated=tonumber(redis.call('HGET',KEYS[1],'rotatedAt') or '0')
if current==ARGV[1] and now-rotated<=tonumber(ARGV[3]) then
  return 'same'
elseif current==ARGV[1] then
  redis.call('HSET',KEYS[1],'used:'..current,'1','previousHash',current,'refreshTokenHash',ARGV[2],'rotatedAt',now)
elseif previous==ARGV[1] and now-rotated<=tonumber(ARGV[3]) and current==ARGV[2] then
else
  if redis.call('HEXISTS',KEYS[1],'used:'..ARGV[1])==1 then
    for _,id in ipairs(redis.call('SMEMBERS',KEYS[3])) do redis.call('DEL','auth:session:'..owner..':'..id,'auth:session-owner:'..id) end
    redis.call('DEL',KEYS[3]); return 'replay'
  end
  return 'invalid'
end
redis.call('EXPIRE',KEYS[1],ARGV[4]); redis.call('EXPIRE',KEYS[2],ARGV[4]); redis.call('EXPIRE',KEYS[3],ARGV[4]); return 'ok'`;

// Lua script that deletes one session if the token is valid.
const REVOKE=`
local owner=redis.call('GET',KEYS[2]); if owner~=ARGV[1] then return 0 end
local current=redis.call('HGET',KEYS[1],'refreshTokenHash'); local previous=redis.call('HGET',KEYS[1],'previousHash');
local time=redis.call('TIME');local now=tonumber(time[1])*1000+math.floor(tonumber(time[2])/1000)
if current~=ARGV[2] and not (previous==ARGV[2] and now-tonumber(redis.call('HGET',KEYS[1],'rotatedAt') or '0')<=${GRACE}) then return 0 end
redis.call('DEL',KEYS[1],KEYS[2]);redis.call('SREM',KEYS[3],ARGV[3]);return 1`;

// Lua script that deletes all the sessions of a user, except the current one if its token is given.
const REVOKE_ALL=`
local keep=''; if ARGV[2]~='' then
local k='auth:session:'..ARGV[1]..':'..ARGV[2];local current=redis.call('HGET',k,'refreshTokenHash');local prev=redis.call('HGET',k,'previousHash');local t=redis.call('TIME');local now=tonumber(t[1])*1000+math.floor(tonumber(t[2])/1000)
if current==ARGV[3] or (prev==ARGV[3] and now-tonumber(redis.call('HGET',k,'rotatedAt') or '0')<=${GRACE}) then keep=ARGV[2] end end
for _,id in ipairs(redis.call('SMEMBERS',KEYS[1])) do if id~=keep then redis.call('DEL','auth:session:'..ARGV[1]..':'..id,'auth:session-owner:'..id);redis.call('SREM',KEYS[1],id) end end
if keep=='' then redis.call('DEL',KEYS[1]) end;return 1`;

// Creates a session and returns its refresh token.
async function issue(userId, meta = {}) {
  const id = crypto.randomUUID();
  const token = `${id}.${crypto.randomBytes(32).toString('base64url')}`;
  await call((client) => client.eval(CREATE, 3, session(userId, id), lookup(id), index(userId),
    hash(token), String(meta.userAgent || '').slice(0, 512), String(meta.ip || '').slice(0, 128),
    new Date().toISOString(), TTL_SECONDS, userId, id));
  return token;
}

// Returns the id of the user who owns a refresh token.
async function ownerOf(token) {
  const parsed = parse(token);
  if (!parsed) throw invalidRefresh();
  const userId = await call((client) => client.get(lookup(parsed.id)));
  if (!userId) throw invalidRefresh();
  return userId;
}

// Replaces the refresh token of a session with a new one, or returns the same one if it was just replaced.
async function refreshSession(userId, token) {
  const parsed = parse(token);
  if (!parsed) throw invalidRefresh();
  const secret = crypto.createHmac('sha256', keyForPurpose('rotation')).update(token).digest('base64url');
  const next = `${parsed.id}.${secret}`;
  const result = await call((client) => client.eval(ROTATE, 3, session(userId, parsed.id), lookup(parsed.id),
    index(userId), hash(token), hash(next), GRACE, TTL_SECONDS, userId));
  if (result === 'same') return token;
  if (result !== 'ok') throw invalidRefresh();
  return next;
}

// Closes the session of a refresh token.
async function revoke(token) {
  const parsed = parse(token);
  if (!parsed) return;
  const userId = await call((client) => client.get(lookup(parsed.id)));
  if (userId) {
    await call((client) => client.eval(REVOKE, 3, session(userId, parsed.id), lookup(parsed.id),
      index(userId), userId, hash(token), parsed.id));
  }
}

// Closes all the sessions of a user except the current one.
async function revokeOtherSessions(userId, token) {
  const parsed = parse(token);
  await call((client) => client.eval(REVOKE_ALL, 1, index(userId), userId,
    parsed?.id || '', parsed ? hash(token) : ''));
}

// Closes all the sessions of a user.
async function revokeAllSessions(userId) {
  return revokeOtherSessions(userId);
}

// Lua script that checks that a session proof matches a saved session.
const CHECK_PROOF = `
if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
if redis.call('HGET',KEYS[1],'refreshTokenHash')~=ARGV[2] then return 0 end
return 1`;

// Checks that a session proof is still valid.
async function validSessionProof(proof) {
  if (!proof || !UUID.test(proof.userId || '') || !UUID.test(proof.sessionId || '') || !/^[0-9a-f]{64}$/.test(proof.tokenHash || '')) return false;
  return Number(await call(client => client.eval(CHECK_PROOF, 2, session(proof.userId, proof.sessionId), lookup(proof.sessionId), proof.userId, proof.tokenHash))) === 1;
}

// Creates a proof that the user is logged in, used to link a Google account.
async function sessionProof(token) {
  const parsed = parse(token);
  if (!parsed) throw invalidRefresh();
  const proof = { userId: await ownerOf(token), sessionId: parsed.id, tokenHash: hash(token) };
  if (!await validSessionProof(proof)) throw invalidRefresh();
  return proof;
}

module.exports = { sessionProof, validSessionProof, TTL_SECONDS, issue, ownerOf, refreshSession, revoke, revokeOtherSessions, revokeAllSessions, keyForPurpose, invalidRefresh, call };
