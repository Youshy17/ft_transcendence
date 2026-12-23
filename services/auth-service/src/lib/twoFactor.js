'use strict';
const crypto=require('node:crypto');
const {AppError}=require('./errors');
const {call,keyForPurpose}=require('./refreshTokens');
const mailer=require('./mailer');
const TTL=600;
const key=id=>`auth:2fa:${id}`;
const cooldown=id=>`auth:2fa:resend:${id}`;
const generateCode=()=>String(crypto.randomInt(0,1000000)).padStart(6,'0');
const codeHash=(id,code)=>crypto.createHmac('sha256',keyForPurpose('2fa')).update(`${id}:${code}`).digest('hex');
const credentialStamp=user=>crypto.createHmac('sha256',keyForPurpose('credential')).update(`${user.id}:${user.passwordHash||''}:${user.googleId||''}`).digest('hex');
const emailHint=email=>`${email[0]}***@${email.split('@')[1]}`;
const expired=()=>new AppError(410,'challenge_expired','Challenge expired or already used.');
function throttle(seconds){return new AppError(429,'too_many_attempts','Too many attempts.',{retryAfter:Math.max(1,seconds)});}
const CREATE=`redis.call('HSET',KEYS[1],'userId',ARGV[1],'purpose',ARGV[2],'codeHash',ARGV[3],'attempts','0','sessionMeta',ARGV[4],'email',ARGV[5],'credentialStamp',ARGV[6]);redis.call('EXPIRE',KEYS[1],600);redis.call('SET',KEYS[2],'1','EX',60);return 1`;
const VERIFY=`
local purpose=redis.call('HGET',KEYS[1],'purpose');if not purpose or purpose~=ARGV[1] then return {'expired'} end
local uid=redis.call('HGET',KEYS[1],'userId');if ARGV[2]~='' and uid~=ARGV[2] then return {'expired'} end
local ttl=redis.call('TTL',KEYS[1]);local attempts=tonumber(redis.call('HGET',KEYS[1],'attempts') or '0');if attempts>=5 then return {'limited',ttl} end
if redis.call('HGET',KEYS[1],'codeHash')~=ARGV[3] then
 attempts=redis.call('HINCRBY',KEYS[1],'attempts',1);if attempts>=5 then return {'limited',ttl} end;return {'wrong',5-attempts}
end
local meta=redis.call('HGET',KEYS[1],'sessionMeta');local stamp=redis.call('HGET',KEYS[1],'credentialStamp');redis.call('DEL',KEYS[1],KEYS[2]);return {'ok',uid,meta,stamp}`;
const RESEND=`
local p=redis.call('HGET',KEYS[1],'purpose');if p~='login' and p~='verify_email' then return {'expired'} end
local ttl=redis.call('TTL',KEYS[1]);if tonumber(redis.call('HGET',KEYS[1],'attempts') or '0')>=5 then return {'limited',ttl} end
local wait=redis.call('TTL',KEYS[2]);if wait>=0 then return {'limited',wait} end
redis.call('HSET',KEYS[1],'codeHash',ARGV[1]);redis.call('SET',KEYS[2],'1','EX',60);return {'ok',redis.call('HGET',KEYS[1],'email'),p}`;
async function createChallenge(user, purpose, meta = {}) {
  const id = crypto.randomUUID();
  const code = generateCode();
  await call((client) => client.eval(CREATE, 2, key(id), cooldown(id), user.id, purpose,
    codeHash(id, code), JSON.stringify(meta), user.email, credentialStamp(user)));
  try {
    await mailer.sendVerificationCode(user.email, code, purpose);
  } catch (error) {
    await call((client) => client.del(key(id), cooldown(id))).catch(() => {});
    throw error;
  }
  return { challengeId: id, expiresIn: TTL, emailHint: emailHint(user.email) };
}

async function verifyChallenge(id, code, purpose, userId = '') {
  const [status, a, b, c] = await call((client) => client.eval(VERIFY, 2, key(id), cooldown(id),
    purpose, userId, codeHash(id, code)));
  if (status === 'expired') throw expired();
  if (status === 'limited') throw throttle(a);
  if (status === 'wrong') throw new AppError(400, 'invalid_code', 'This code is not valid.', { attemptsLeft: a });
  if (status !== 'ok') throw expired();
  return { userId: a, meta: JSON.parse(b), credentialStamp: c };
}

async function resend(id) {
  const code = generateCode();
  const [status, value, purpose] = await call((client) => client.eval(RESEND, 2, key(id), cooldown(id), codeHash(id, code)));
  if (status === 'expired') throw expired();
  if (status === 'limited') throw throttle(value);
  await mailer.sendVerificationCode(value, code, purpose);
}

function assertMode(user, purpose) {
  if (purpose === 'enable' && user.twoFactorEnabled) {
    throw new AppError(409, 'two_factor_already_enabled', 'Two-factor authentication already enabled.');
  }
  if (purpose === 'disable' && !user.twoFactorEnabled) {
    throw new AppError(409, 'two_factor_not_enabled', 'Two-factor authentication not enabled.');
  }
}

module.exports = { generateCode, codeHash, credentialStamp, createChallenge, verifyChallenge, resend, assertMode, expired };
