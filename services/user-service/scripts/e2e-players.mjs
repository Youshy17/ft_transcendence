// Player profiles, and the internal route competition-service uses.
// Run: node services/user-service/scripts/e2e-players.mjs
import { randomUUID } from 'node:crypto';
import { api, check, finish, internal, is, makeAdmin, makePlayer, show, sql, tag, U } from './e2e-lib.mjs';

const admin = await makeAdmin();
const pia = await makePlayer('pia');
const noProfile = await makePlayer('nop', { profile: false });
const asked = (id) => internal('competition-service', `http://user-service:3002/internal/players/${id}`);
let r;

console.log('\n# teams and statistics live in other services');
r = await api('PATCH', `${U}/players/me`, pia.tok, { teamIds: [randomUUID()], jerseyNumber: 10 });
check('teamIds is ignored', r.status === 200 && r.body.jerseyNumber === 10 && !('teamIds' in r.body), show(r));
check('no stats in my player profile', !('stats' in r.body));
r = await api('GET', `${U}/players/${pia.id}`);
check('nor in the public one', r.status === 200 && !('stats' in r.body) && !('teamIds' in r.body), show(r));
r = await api('PATCH', `${U}/players/${pia.id}/stats`, admin.tok, { goals: 3 });
check('PATCH /players/:userId/stats is gone -> 404', is(r, 404, 'not_found'), show(r));

console.log('\n# edit and delete');
r = await api('PATCH', `${U}/players/${pia.id}`, admin.tok, { position: 'goalkeeper' });
check('an admin edits a player profile', r.status === 200 && r.body.position === 'goalkeeper', show(r));
r = await api('PATCH', `${U}/players/${pia.id}`, noProfile.tok, { position: 'forward' });
check('another player cannot -> 403', is(r, 403, 'forbidden'), show(r));
r = await api('GET', `${U}/players/me`, noProfile.tok);
check('no player profile -> 204, no body', r.status === 204 && r.body === '', show(r));

console.log('\n# gender');
const gia = await makePlayer('gia', { profile: false });
const giaPlayer = { position: 'forward', preferredFoot: 'left', height: 170, weight: 60, jerseyNumber: 7 };
r = await api('POST', `${U}/players/me`, gia.tok, giaPlayer);
check('a new player profile needs a gender -> 400', is(r, 400, 'invalid_input') && r.body.details?.fields?.gender, show(r));
r = await api('POST', `${U}/players/me`, gia.tok, { ...giaPlayer, gender: 'other' });
check('male or female only -> 400', is(r, 400, 'invalid_input') && r.body.details?.fields?.gender, show(r));
r = await api('POST', `${U}/players/me`, gia.tok, { ...giaPlayer, gender: 'female' });
check('created with it', r.status === 201 && r.body.gender === 'female', show(r));
r = await api('GET', `${U}/players/${gia.id}`);
check('everyone sees it, guests too', r.status === 200 && r.body.gender === 'female', show(r));
r = await api('GET', `${U}/players?search=gia_${tag}`);
check('in the player list too', r.body.items?.length === 1 && r.body.items[0].gender === 'female', show(r));
r = await api('PATCH', `${U}/players/me`, gia.tok, { gender: 'female', jerseyNumber: 8 });
check('sending the same value again is fine', r.status === 200 && r.body.jerseyNumber === 8, show(r));
r = await api('PATCH', `${U}/players/me`, gia.tok, { gender: 'male', jerseyNumber: 9 });
check('the player cannot change it -> 403 gender_locked', is(r, 403, 'gender_locked'), show(r));
r = await api('GET', `${U}/players/me`, gia.tok);
check('and nothing of that request was saved', r.body.gender === 'female' && r.body.jerseyNumber === 8, show(r));
r = await api('PATCH', `${U}/players/me`, gia.tok, { gender: null });
check('nor set it back to null -> 400', is(r, 400, 'invalid_input') && r.body.details?.fields?.gender, show(r));
r = await api('PATCH', `${U}/players/${gia.id}`, admin.tok, { gender: 'male' });
check('an admin can change it', r.status === 200 && r.body.gender === 'male', show(r));
check('competition-service reads it', asked(gia.id).body?.gender === 'male');

console.log('\n# a player profile from before the gender existed');
sql(`UPDATE users.player_profiles SET gender = NULL WHERE user_id = '${gia.id}'`);
r = await api('GET', `${U}/players/me`, gia.tok);
check('has gender null', r.status === 200 && r.body.gender === null, show(r));
check('competition-service gets null', asked(gia.id).body?.gender === null);
r = await api('PATCH', `${U}/players/me`, gia.tok, { jerseyNumber: 10 });
check('other changes still work without it', r.status === 200 && r.body.gender === null, show(r));
r = await api('PATCH', `${U}/players/me`, gia.tok, { gender: 'female' });
check('the player sets it once', r.status === 200 && r.body.gender === 'female', show(r));
r = await api('PATCH', `${U}/players/me`, gia.tok, { gender: 'male' });
check('then it is locked', is(r, 403, 'gender_locked'), show(r));

console.log('\n# GET /internal/players/:userId');
r = asked(pia.id);
check('a player: id, username, position, jersey number, gender', r.status === 200
  && JSON.stringify(r.body) === JSON.stringify({ userId: pia.id, username: `pia_${tag}`, position: 'goalkeeper', jerseyNumber: 10, gender: 'male' }), show(r));
check('a user without player profile -> 404 player_not_found', is(asked(noProfile.id), 404, 'player_not_found'));
check('an unknown user -> 404 player_not_found', is(asked(randomUUID()), 404, 'player_not_found'));
check('a bad id -> 400 invalid_input', is(asked('abc'), 400, 'invalid_input'));
r = await api('GET', `/internal/players/${pia.id}`);
check('not reachable from outside', r.body?.userId === undefined, show(r));
r = internal('competition-service', `http://user-service:3002/internal/teams/${randomUUID()}/players`);
check('GET /internal/teams/:teamId/players is gone', is(r, 404, 'not_found'), show(r));
await api('DELETE', `${U}/me`, pia.tok);
check('a deleted user -> 404 player_not_found', is(asked(pia.id), 404, 'player_not_found'));

finish();
