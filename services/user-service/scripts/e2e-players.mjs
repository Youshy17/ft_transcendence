// Player profiles, and the internal route competition-service uses.
// Run: node services/user-service/scripts/e2e-players.mjs
import { randomUUID } from 'node:crypto';
import { api, check, finish, internal, is, makeAdmin, makePlayer, show, tag, U } from './e2e-lib.mjs';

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
check('no player profile -> 404 player_profile_not_found', is(r, 404, 'player_profile_not_found'), show(r));

console.log('\n# GET /internal/players/:userId');
r = asked(pia.id);
check('a player: id, username, position, jersey number', r.status === 200
  && JSON.stringify(r.body) === JSON.stringify({ userId: pia.id, username: `pia_${tag}`, position: 'goalkeeper', jerseyNumber: 10 }), show(r));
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
