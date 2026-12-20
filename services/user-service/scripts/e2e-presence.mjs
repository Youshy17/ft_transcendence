// `online` in the friends list: the heartbeat (PUT and DELETE /me/presence), and any other call counting too.
// The 90 s timeout is checked by the unit test (src/presence/presence.service.spec.ts): it is too slow for this script.
// Run: node services/user-service/scripts/e2e-presence.mjs
import { api, check, finish, is, makePlayers, show, signed, U } from './e2e-lib.mjs';

const P = `${U}/me/presence`;
const [ana, bob, cam] = await makePlayers('on', 3);
for (const friend of [bob, cam]) {
  const { body } = await api('POST', `${U}/friends/requests`, ana.tok, { addresseeId: friend.id });
  await api('PATCH', `${U}/friends/requests/${body.id}/accept`, friend.tok);
}
/** what someone's friends list says, by friend id */
const friendsOf = async (who) => {
  const r = await api('GET', `${U}/friends`, who.tok);
  return { ...r, online: Object.fromEntries((r.body.items ?? []).map((f) => [f.friend.id, f.online])) };
};
let r;

console.log('\n# the routes');
check('PUT without a token -> 401 missing_token', is(await api('PUT', P), 401, 'missing_token'));
check('DELETE without a token -> 401 missing_token', is(await api('DELETE', P), 401, 'missing_token'));
r = await api('PUT', P, bob.tok);
check('PUT -> 204, no body', r.status === 204 && r.body === '', show(r));
r = await api('DELETE', P, bob.tok);
check('DELETE -> 204, no body', r.status === 204 && r.body === '', show(r));
check('DELETE again -> 204, nothing to do', (await api('DELETE', P, bob.tok)).status === 204);
check('PUT works before POST /me (no profile yet)', (await api('PUT', P, signed().tok)).status === 204);

console.log('\n# the friends list');
await api('DELETE', P, bob.tok);
await api('DELETE', P, cam.tok);
r = await friendsOf(ana);
check('both logged out: false and false, never null', r.status === 200 && r.online[bob.id] === false && r.online[cam.id] === false, show(r));
await api('PUT', P, bob.tok);
r = await friendsOf(ana);
check('bob sends the heartbeat: bob true, cam still false', r.online[bob.id] === true && r.online[cam.id] === false, show(r));
await api('DELETE', P, bob.tok);
r = await friendsOf(ana);
check('bob logs out: false at once', r.online[bob.id] === false, show(r));
await api('GET', `${U}/me`, cam.tok);
r = await friendsOf(ana);
check('any other call counts: cam reads his profile -> true', r.online[cam.id] === true, show(r));
r = await friendsOf(bob);
check('the other way: ana, who just called, is online for bob', r.online[ana.id] === true, show(r));

console.log('\n# what does not count, and who sees it');
await api('DELETE', P, cam.tok);
const expired = signed({ sub: cam.id, exp: Math.floor(Date.now() / 1000) - 60 });
r = await api('GET', `${U}/me`, expired.tok);
check('a call with an expired token -> 401 invalid_token', is(r, 401, 'invalid_token'), show(r));
r = await friendsOf(ana);
check('...and it does not make cam online', r.online[cam.id] === false, show(r));
r = await api('GET', `${U}/${bob.id}`, cam.tok);
check('a public profile does not show it (only friends see it)', r.status === 200 && !('online' in r.body), show(r));

finish();
