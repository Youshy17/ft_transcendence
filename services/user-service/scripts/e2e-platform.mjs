// Guests, tokens, error format and profile rules.
// Run: node services/user-service/scripts/e2e-platform.mjs
import { randomUUID } from 'node:crypto';
import { api, check, finish, is, makeAdmin, makePlayer, me, show, signed, tag, token, U } from './e2e-lib.mjs';

const admin = makeAdmin();
const [ana, bob] = [await makePlayer('ana'), await makePlayer('bob')];
let r;

console.log('\n# guests');
r = await api('GET', `${U}/${ana.id}`);
check('guest reads a public profile', r.status === 200 && r.body.username === `ana_${tag}`, show(r));
check('the public profile has no private field', ['email', 'dateOfBirth', 'role'].every((k) => !(k in r.body)), show(r));
r = await api('GET', `${U}/?search=ana_${tag}`);
check('guest searches profiles', r.status === 200 && r.body.total === 1, show(r));
r = await api('GET', `${U}/players/${ana.id}`);
check('guest reads a player profile, without the weight', r.status === 200 && !('weight' in r.body), show(r));
r = await api('GET', `${U}/players`);
check('guest lists players', r.status === 200 && r.body.items.length > 0);
for (const [method, path] of [['GET', '/me'], ['PATCH', '/me'], ['GET', '/players/me'], ['GET', '/friends'], ['DELETE', `/${ana.id}`]]) {
  r = await api(method, `${U}${path}`);
  check(`guest ${method} ${path.replace(ana.id, ':id')} -> 401 missing_token`, is(r, 401, 'missing_token'), show(r));
}
r = await api('GET', `${U}/${ana.id}`, 'not.a.token');
check('bad token on a guest route -> 401 invalid_token', is(r, 401, 'invalid_token'), show(r));
r = await api('GET', `${U}/me`, signed({ role: ['player'], exp: 1 }).tok);
check('expired token -> 401 invalid_token', is(r, 401, 'invalid_token'), show(r));

console.log('\n# roles in the token');
const today = signed({ roles: ['user'], aud: 'transcendence-api' });   // what auth-service signs at the moment
r = await api('DELETE', `${U}/${bob.id}`, today.tok);
check('token without role on an admin route -> 403, not 500', is(r, 403, 'forbidden'), show(r));
r = await api('POST', `${U}/me`, today.tok, me('today'));
check('token without role creates a profile as player', r.status === 201 && r.body.role.join() === 'player', show(r));
const unknown = signed({ role: ['user', 'manager'] });
r = await api('POST', `${U}/me`, unknown.tok, me('unknown'));
check('unknown roles are ignored, known ones kept', r.status === 201 && r.body.role.join() === 'manager', show(r));
r = await api('DELETE', `${U}/${bob.id}`, ana.tok);
check('player on an admin route -> 403 forbidden', is(r, 403, 'forbidden'), show(r));

console.log('\n# error format');
r = await api('GET', `${U}/abc`);
check('bad uuid -> 400 invalid_input', is(r, 400, 'invalid_input'), show(r));
r = await api('GET', `${U}/?limit=999`);
check('bad query -> details.fields.limit', is(r, 400, 'invalid_input') && r.body.details.fields.limit, show(r));
r = await api('PATCH', `${U}/me`, ana.tok, '{"bio":');
check('broken JSON -> 400 invalid_input', is(r, 400, 'invalid_input'), show(r));
r = await api('GET', `${U}/nothing/here`);
check('unknown route -> 404 not_found', is(r, 404, 'not_found'), show(r));
r = await api('GET', `${U}/${randomUUID()}`);
check('unknown user -> 404 user_not_found', is(r, 404, 'user_not_found'), show(r));

console.log('\n# profile');
const fresh = { id: randomUUID() };
fresh.tok = token('player', fresh.id);
r = await api('GET', `${U}/me`, fresh.tok);
check('GET /me before onboarding -> 404 user_not_found', is(r, 404, 'user_not_found'), show(r));
r = await api('POST', `${U}/players/me`, fresh.tok, { position: 'forward', preferredFoot: 'left', height: 180, weight: 75, jerseyNumber: 9 });
check('player profile before onboarding -> 404 profile_required', is(r, 404, 'profile_required'), show(r));
r = await api('POST', `${U}/friends/requests`, fresh.tok, { addresseeId: ana.id });
check('friend request before onboarding -> 404 profile_required', is(r, 404, 'profile_required'), show(r));
r = await api('POST', `${U}/me`, fresh.tok, me('ana'));
check('username in use -> 409 username_taken', is(r, 409, 'username_taken'), show(r));
const sameMail = signed({ role: ['player'], email: (await api('GET', `${U}/me`, ana.tok)).body.email });
r = await api('POST', `${U}/me`, sameMail.tok, me('mail'));
check('email in use -> 409 email_taken', is(r, 409, 'email_taken'), show(r));
r = await api('POST', `${U}/me`, ana.tok, me('again'));
check('POST /me twice -> 409 user_exists', is(r, 409, 'user_exists'), show(r));
r = await api('POST', `${U}/players/me`, ana.tok, { position: 'forward', preferredFoot: 'left', height: 180, weight: 75, jerseyNumber: 9 });
check('second player profile -> 409 player_profile_exists', is(r, 409, 'player_profile_exists'), show(r));

const bad = async (name, path, body, field) => {
  const x = await api('PATCH', `${U}${path}`, ana.tok, body);
  check(`${name} -> 400`, is(x, 400, 'invalid_input') && (!field || x.body.details.fields[field]), show(x));
};
await bad('firstName null', '/me', { firstName: null }, 'firstName');
await bad('username null', '/me', { username: null }, 'username');
await bad('firstName of spaces', '/me', { firstName: '   ' }, 'firstName');
await bad('position null', '/players/me', { position: null }, 'position');
await bad('jersey number null', '/players/me', { jerseyNumber: null }, 'jerseyNumber');
await bad('birth date in the future', '/me', { dateOfBirth: '2090-01-01' }, 'dateOfBirth');
await bad('birth date that does not exist', '/me', { dateOfBirth: '2001-02-30' }, 'dateOfBirth');
await bad('bio over 500 characters', '/me', { bio: 'x'.repeat(501) }, 'bio');
await bad('NUL character', '/me', { bio: 'a\u0000b' });
r = await api('PATCH', `${U}/me`, ana.tok, { bio: 'x'.repeat(500), firstName: '  Ana   Maria ' });
check('bio of 500 characters, and spaces in names are cleaned', r.status === 200 && r.body.firstName === 'Ana Maria', show(r));
r = await api('PATCH', `${U}/me`, ana.tok, { bio: null });
check('bio null clears it', r.status === 200 && r.body.bio === null, show(r));

console.log('\n# delete and restore');
r = await api('DELETE', `${U}/me`, bob.tok);
check('delete my profile', r.status === 204);
r = await api('GET', `${U}/${bob.id}`);
check('a deleted user -> 404 user_not_found', is(r, 404, 'user_not_found'), show(r));
r = await api('POST', `${U}/me`, bob.tok, me('bob'));
check('I can create it again', r.status === 201 && r.body.id === bob.id, show(r));
await api('DELETE', `${U}/${bob.id}`, admin.tok);
r = await api('POST', `${U}/me`, bob.tok, me('bob'));
check('not after an admin deleted it -> 403 account_disabled_by_admin', is(r, 403, 'account_disabled_by_admin'), show(r));
r = await api('PATCH', `${U}/${bob.id}/restore`, admin.tok);
check('an admin restores it', r.status === 200 && r.body.id === bob.id, show(r));
r = await api('PATCH', `${U}/${bob.id}/restore`, admin.tok);
check('restore twice -> 404 deleted_user_not_found', is(r, 404, 'deleted_user_not_found'), show(r));

finish();
