#!/usr/bin/env node
/**
 * Makes a test JWT like auth-service does (RS256, issuer auth-service, audience transcendence-api, "roles" array),
 * signed with the SHARED private key (infra/keys/jwt_private.pem, created by scripts/gen-keys.sh).
 * No npm packages needed: runs on the host with plain `node`.
 *
 *   node scripts/fake-token.cjs [roles] [sub] [email]
 *   node scripts/fake-token.cjs                       -> player, random user id
 *   node scripts/fake-token.cjs admin                 -> admin, random user id
 *   node scripts/fake-token.cjs player,organizer <uuid> -> fixed user id (same user every time)
 *
 * competition-service trusts the token's roles. user-service does not: it uses the roles saved in the
 * profile, so an admin there needs a profile with admin (scripts/set-roles.mjs).
 *
 * The token goes to stdout (TOKEN=$(node scripts/fake-token.cjs)); the user id goes to stderr.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const [rolesArg = 'player', sub = crypto.randomUUID(), emailArg] = process.argv.slice(2);
const roles = rolesArg.split(',').map((r) => r.trim()).filter(Boolean);
const email = emailArg ?? `${roles[0]}-${sub.replace(/-/g, '').slice(0, 12)}@mail.com`;

if (!UUID.test(sub)) {
  console.error(`sub must be a valid UUID (the API rejects others), got: ${sub}`);
  process.exit(1);
}

const keyPath =
  process.env.JWT_PRIVATE_KEY_PATH ?? path.resolve(__dirname, '../../../infra/keys/jwt_private.pem');
let privateKey;
try {
  privateKey = fs.readFileSync(keyPath, 'utf8');
} catch {
  console.error(`cannot read ${keyPath}\nrun "bash scripts/gen-keys.sh" from the repo root first.`);
  process.exit(1);
}

const b64url = (data) => Buffer.from(data).toString('base64url');
const now = Math.floor(Date.now() / 1000);

const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
const payload = b64url(
  JSON.stringify({ sub, email, roles, iat: now, exp: now + 7 * 24 * 3600, iss: 'auth-service', aud: 'transcendence-api' }),
);
const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');

console.error(`sub=${sub} roles=${roles.join(',')} email=${email}`);
console.log(`${header}.${payload}.${signature}`);
