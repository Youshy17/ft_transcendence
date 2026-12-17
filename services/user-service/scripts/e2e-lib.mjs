// The end-to-end helpers live in competition-service (api, check, tokens, RabbitMQ tap...).
// This file adds what only the user-service scripts need.
import crypto, { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { api, ROOT, show, tag, token } from '../../competition-service/scripts/e2e-lib.mjs';

export * from '../../competition-service/scripts/e2e-lib.mjs';

export const U = '/api/users';

/** a valid POST /me body */
export const me = (name, data = {}) => ({
  firstName: 'Test', lastName: 'User', username: `${name}_${tag}`, dateOfBirth: '2000-01-01', nationality: 'MA', ...data,
});

/**
 * An admin of user-service. user-service checks the roles saved in the profile, not the token's, so
 * the admin gets a profile and scripts/set-roles.mjs gives it admin, the way the very first admin is made.
 * (This replaces competition-service's makeAdmin, which only signs a token.)
 */
export async function makeAdmin() {
  const id = randomUUID();
  const tok = token('admin', id);
  const r = await api('POST', `${U}/me`, tok, me(`admin${id.slice(0, 6)}`));
  if (r.status !== 201) throw new Error(`admin profile not created: ${show(r)}`);
  execFileSync('docker', ['compose', 'exec', '-T', 'user-service', 'node', 'scripts/set-roles.mjs', id, 'player,admin'],
    { cwd: ROOT, stdio: 'ignore' });
  return { id, tok };
}

/** signs any payload with the development key, for tokens that fake-token.cjs cannot make */
export function signed(claims = {}) {
  const key = fs.readFileSync(`${ROOT}/infra/keys/jwt_private.pem`, 'utf8');
  const part = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const id = randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const head = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
    sub: id, email: `${id.slice(0, 13)}@mail.com`, iat: now, exp: now + 900, iss: 'auth-service', ...claims,
  })}`;
  return { id, tok: `${head}.${crypto.sign('RSA-SHA256', Buffer.from(head), key).toString('base64url')}` };
}

/** runs one SQL statement on the local development database */
export const sql = (query) =>
  execFileSync('docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c',
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -c "$0"', query], { cwd: ROOT }).toString().trim();
