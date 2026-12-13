// The 14 user.* events, and auth.user_role_changed. Publishes fake auth events.
// Run: node services/user-service/scripts/e2e-events.mjs
import { randomUUID } from 'node:crypto';
import { api, check, finish, makeAdmin, makePlayer, me, rabbitTap, sleep, token, U } from './e2e-lib.mjs';

const admin = makeAdmin();
const tap = await rabbitTap();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** runs one request, then compares the single event it published */
async function expectEvent(name, run, key, actorId, notify, data) {
  await tap.take();
  const res = await run();
  const mine = (await tap.take()).filter((x) => x.key.startsWith('user.'));
  const [{ key: got, event = {}, persistent } = {}] = mine;
  const { eventId, v, occurredAt, actorId: actor, notify: told, ...rest } = event;
  check(`${key}: ${name}`, mine.length === 1 && got === key && persistent && eventId && v === 1 && !Number.isNaN(Date.parse(occurredAt))
    && actor === actorId && same(told, notify) && same(rest, data), `[${res.status}] ${JSON.stringify(mine)}`);
  return res;
}
async function expectNone(name, run) {
  await tap.take();
  const res = await run();
  const mine = (await tap.take()).filter((x) => x.key.startsWith('user.'));
  check(`no event: ${name}`, mine.length === 0, `[${res.status}] ${JSON.stringify(mine)}`);
}

console.log('\n# profiles');
const eva = { id: randomUUID() };
eva.tok = token('player', eva.id);
const username = me('eva').username;
const created = [eva.id, [eva.id], { userId: eva.id, username }];
await expectEvent('onboarding', () => api('POST', `${U}/me`, eva.tok, me('eva')), 'user.profile_created', ...created);
await expectNone('a second POST /me', () => api('POST', `${U}/me`, eva.tok, me('eva')));
await expectEvent('names only what changed', () => api('PATCH', `${U}/me`, eva.tok, { nationality: 'FR', bio: 'Hello', lastName: 'User' }),
  'user.profile_updated', eva.id, [eva.id], { userId: eva.id, fields: ['nationality', 'bio'] });
await expectNone('an edit that changes nothing', () => api('PATCH', `${U}/me`, eva.tok, { bio: 'Hello' }));
await expectEvent('by an admin, for the user', () => api('PATCH', `${U}/${eva.id}`, admin.tok, { bio: 'Edited' }),
  'user.profile_updated', admin.id, [eva.id], { userId: eva.id, fields: ['bio'] });
await expectEvent('by myself, nobody to tell', () => api('DELETE', `${U}/me`, eva.tok),
  'user.user_deleted', eva.id, [], { userId: eva.id, deletedById: eva.id });
await expectEvent('coming back', () => api('POST', `${U}/me`, eva.tok, me('eva')), 'user.profile_created', ...created);
await expectEvent('by an admin', () => api('DELETE', `${U}/${eva.id}`, admin.tok),
  'user.user_deleted', admin.id, [admin.id], { userId: eva.id, deletedById: admin.id });
await expectEvent('by an admin', () => api('PATCH', `${U}/${eva.id}/restore`, admin.tok),
  'user.user_restored', admin.id, [eva.id], { userId: eva.id, restoredById: admin.id });

console.log('\n# player profiles');
const player = { position: 'forward', preferredFoot: 'left', height: 170, weight: 60, jerseyNumber: 9 };
await expectEvent('created', () => api('POST', `${U}/players/me`, eva.tok, player),
  'user.player_profile_created', eva.id, [eva.id], { userId: eva.id, position: 'forward', jerseyNumber: 9 });
await expectEvent('edited', () => api('PATCH', `${U}/players/me`, eva.tok, { jerseyNumber: 11 }),
  'user.player_profile_updated', eva.id, [eva.id], { userId: eva.id, position: 'forward', jerseyNumber: 11 });
await expectEvent('deleted by an admin', () => api('DELETE', `${U}/players/${eva.id}`, admin.tok),
  'user.player_profile_deleted', admin.id, [eva.id], { userId: eva.id, position: 'forward', jerseyNumber: 11 });

console.log('\n# friends');
const max = await makePlayer('max');
const F = `${U}/friends`;
const send = () => api('POST', `${F}/requests`, eva.tok, { addresseeId: max.id });
/** the request event needs the id from the answer, so it is read from the outgoing list */
const requestId = async () => (await api('GET', `${F}/requests/outgoing`, eva.tok)).body.items[0].id;
const pair = (id) => ({ requestId: id, requesterId: eva.id, addresseeId: max.id });

await tap.take();
let r = await send();
let [sent] = (await tap.take()).filter((x) => x.key.startsWith('user.'));
check('user.friend_request_sent: tells the addressee', sent?.key === 'user.friend_request_sent' && same(sent.event.notify, [max.id])
  && sent.event.requestId === r.body.id && sent.event.requesterId === eva.id && sent.event.addresseeId === max.id, JSON.stringify(sent));
let id = await requestId();
await expectEvent('only the sender is told', () => api('DELETE', `${F}/requests/${id}`, eva.tok), 'user.friend_request_cancelled', eva.id, [eva.id], pair(id));
id = (await send()).body.id;
await expectEvent('the sender is NOT told', () => api('PATCH', `${F}/requests/${id}/reject`, max.tok), 'user.friend_request_rejected', max.id, [max.id], pair(id));
await expectNone('reopen', () => api('PATCH', `${F}/requests/${id}/reopen`, max.tok));
id = (await send()).body.id;
await expectEvent('tells the sender', () => api('PATCH', `${F}/requests/${id}/accept`, max.tok), 'user.friend_request_accepted', max.id, [eva.id], pair(id));
await expectEvent('only the actor is told', () => api('DELETE', `${F}/${max.id}`, eva.tok), 'user.friend_removed', eva.id, [eva.id], { userId: eva.id, friendId: max.id });
const block = [eva.id, [eva.id], { blockerId: eva.id, blockedId: max.id }];
await expectEvent('only the blocker is told', () => api('POST', `${F}/blocks/${max.id}`, eva.tok), 'user.user_blocked', ...block);
await expectNone('a refused request', () => api('POST', `${F}/requests`, max.tok, { addresseeId: eva.id }));
await expectEvent('only the blocker is told', () => api('DELETE', `${F}/blocks/${max.id}`, eva.tok), 'user.user_unblocked', ...block);

console.log('\n# auth.user_role_changed (simulated)');
const roles = async (who) => (await api('GET', `${U}/me`, who.tok)).body.role?.join();
const changed = (userId, role, eventId = randomUUID()) => ({ eventId, v: 1, occurredAt: new Date().toISOString(), actorId: admin.id, notify: [userId], userId, role, changedById: admin.id });
const change = async (event) => { tap.publish('auth.user_role_changed', event); await sleep(500); };
const toManager = changed(max.id, ['player', 'manager']);
await change(toManager);
check('the roles are copied', (await roles(max)) === 'player,manager', await roles(max));
await change(changed(max.id, ['player']));
check('and changed again', (await roles(max)) === 'player');
await change(toManager);
check('the same event twice changes nothing', (await roles(max)) === 'player', await roles(max));
const later = { id: randomUUID() };
later.tok = token('manager', later.id);
await change(changed(later.id, ['admin']));
await api('POST', `${U}/me`, later.tok, me('later'));
check('no profile yet: the roles come from the token later', (await roles(later)) === 'manager');
tap.publishRaw('auth.user_role_changed', 'not json');
tap.publish('auth.user_role_changed', { eventId: randomUUID(), userId: max.id, role: 'admin' });
await change(changed(max.id, ['manager']));
check('bad messages are dropped, the next one is applied', (await roles(max)) === 'manager', await roles(max));
r = await api('PATCH', `${U}/${max.id}`, admin.tok, { role: ['admin'], bio: 'x' });
check('PATCH /:id cannot change roles', r.status === 200 && r.body.role.join() === 'manager', JSON.stringify(r.body));

tap.close();
finish();
