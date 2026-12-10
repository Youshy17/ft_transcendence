// Friend requests, friends, blocks, and changes that arrive at the same moment.
// Run: node services/user-service/scripts/e2e-friends.mjs
import { randomUUID } from 'node:crypto';
import { api, check, finish, is, makeAdmin, makePlayers, show, sql, U } from './e2e-lib.mjs';

const F = `${U}/friends`;
const admin = makeAdmin();
const [ana, bob, cam] = await makePlayers('fr', 3);
const send = (from, to) => api('POST', `${F}/requests`, from.tok, { addresseeId: to.id });
const act = (who, id, action) => api('PATCH', `${F}/requests/${id}/${action}`, who.tok);
let r;

console.log('\n# requests');
r = await send(ana, ana);
check('to myself -> 400 cannot_befriend_self', is(r, 400, 'cannot_befriend_self'), show(r));
r = await send(ana, { id: randomUUID() });
check('to an unknown user -> 404 user_not_found', is(r, 404, 'user_not_found'), show(r));
r = await send(ana, bob);
check('send -> 201 pending', r.status === 201 && r.body.status === 'pending', show(r));
let id = r.body.id;
r = await send(ana, bob);
check('twice -> 409 friend_request_already_sent', is(r, 409, 'friend_request_already_sent'), show(r));
r = await send(bob, ana);
check('the other way -> 409 friend_request_incoming_exists', is(r, 409, 'friend_request_incoming_exists'), show(r));
check('the sender cannot accept -> 404 request_not_found', is(await act(ana, id, 'accept'), 404, 'request_not_found'));
check('a third person cannot cancel -> 404', is(await api('DELETE', `${F}/requests/${id}`, cam.tok), 404, 'request_not_found'));
r = await act(bob, id, 'reject');
check('reject: 30 days of cooldown', r.status === 200 && Math.round((Date.parse(r.body.cooldownUntil) - Date.now()) / 86400_000) === 30, show(r));
r = await send(ana, bob);
check('during the cooldown -> 409 cooldown_active with details.until', is(r, 409, 'cooldown_active') && Date.parse(r.body.details.until) > Date.now(), show(r));
check('only who rejected can reopen', is(await act(ana, id, 'reopen'), 404, 'request_not_found') && (await act(bob, id, 'reopen')).status === 200);
r = await send(ana, bob);
check('after reopen it can be sent again', r.status === 201 && r.body.id === id, show(r));
check('accept', (await act(bob, id, 'accept')).body.status === 'accepted');
r = await send(bob, ana);
check('already friends -> 409 already_friends', is(r, 409, 'already_friends'), show(r));

console.log('\n# friends and blocks');
r = await api('GET', F, ana.tok);
check('both see each other', r.body.total === 1 && r.body.items[0].friend.id === bob.id
  && (await api('GET', F, bob.tok)).body.items[0].friend.id === ana.id, show(r));
check('unfriend', (await api('DELETE', `${F}/${bob.id}`, ana.tok)).status === 204);
check('unfriend twice -> 404 friend_not_found', is(await api('DELETE', `${F}/${bob.id}`, ana.tok), 404, 'friend_not_found'));
check('block myself -> 400 cannot_block_self', is(await api('POST', `${F}/blocks/${ana.id}`, ana.tok), 400, 'cannot_block_self'));
check('block', (await api('POST', `${F}/blocks/${bob.id}`, ana.tok)).status === 204);
check('block twice -> 409 already_blocked', is(await api('POST', `${F}/blocks/${bob.id}`, ana.tok), 409, 'already_blocked'));
check('request to someone I blocked -> 409 you_blocked_user', is(await send(ana, bob), 409, 'you_blocked_user'));
const unknown = await send(bob, { id: randomUUID() });
for (const [name, x] of [['send a request', await send(bob, ana)], ['block back', await api('POST', `${F}/blocks/${ana.id}`, bob.tok)]]) {
  check(`blocked person: ${name} -> exactly the unknown-user answer`, x.status === 404 && JSON.stringify(x.body) === JSON.stringify(unknown.body), show(x));
}
check('blocked person cannot unblock -> 404 block_not_found', is(await api('DELETE', `${F}/blocks/${ana.id}`, bob.tok), 404, 'block_not_found'));
check('unblock', (await api('DELETE', `${F}/blocks/${bob.id}`, ana.tok)).status === 204);

console.log('\n# at the same moment');
const N = 20;
const pairs = [];
for (let i = 0; i < N; i++) pairs.push(await makePlayers(`rc${i}x`, 2));
let good = 0, bad = '';
for (const [x, y] of pairs) {
  const codes = (await Promise.all([send(x, y), send(y, x)])).map((q) => (q.status === 201 ? 'ok' : q.body.error)).sort().join();
  if (codes === 'friend_request_incoming_exists,ok') good++; else bad = codes;
}
const ids = pairs.flat().map((p) => `'${p.id}'`).join();
check(`crossed requests: one row each time (${good}/${N})`, good === N && sql(`select count(*) from users.friendships where requester_id in (${ids})`) === `${N}`, bad);
let kept = 0;
for (const [x, y] of pairs) {
  // whoever received the request accepts it and blocks the sender at once
  const inX = (await api('GET', `${F}/requests/incoming`, x.tok)).body.items[0];
  const [who, other] = inX ? [x, y] : [y, x];
  const reqId = (inX ?? (await api('GET', `${F}/requests/incoming`, y.tok)).body.items[0]).id;
  const [b, a] = await Promise.all([api('POST', `${F}/blocks/${other.id}`, who.tok), act(who, reqId, 'accept')]);
  const blocks = (await api('GET', `${F}/blocks`, who.tok)).body.total;
  if (b.status === 204 && [200, 404].includes(a.status) && blocks === 1) kept++; else bad = `${show(b)} ${show(a)} blocks=${blocks}`;
}
check(`a block is never undone by an accept (${kept}/${N})`, kept === N, bad);
let gone = 0;
for (const [x] of pairs) {
  // an edit must not bring back a user an admin deletes at the same moment
  const [d, e] = await Promise.all([api('DELETE', `${U}/${x.id}`, admin.tok), api('PATCH', `${U}/me`, x.tok, { bio: 'still here' })]);
  if (d.status === 204 && [200, 404].includes(e.status) && is(await api('GET', `${U}/${x.id}`), 404)) gone++;
}
check(`an edit never undoes a deletion (${gone}/${N})`, gone === N);

finish();
