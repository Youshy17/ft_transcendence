// Filters, sorting and pages of GET /, GET /players and GET /friends.
// Run: node services/user-service/scripts/e2e-search.mjs
import { randomUUID } from 'node:crypto';
import { api, check, finish, is, makeAdmin, makePlayer, show, tag, U } from './e2e-lib.mjs';

const admin = await makeAdmin();
const country = `Land ${tag}`;
// names take letters only: the same tag, written with a to z
const nameTag = [...parseInt(tag, 36).toString(26)].map((d) => String.fromCharCode(97 + parseInt(d, 26))).join('');
// created one after the other, so "newest first" is known: cleo, bea_x, axel
const people = {};
for (const [name, data, player, gender] of [
  ['axel', { firstName: 'Axel', lastName: `Zed${nameTag}` }, { position: 'goalkeeper', jerseyNumber: 1 }, 'male'],
  ['bea_x', { firstName: `Bea${nameTag}`, lastName: 'Moon' }, { position: 'forward', jerseyNumber: 9 }, 'female'],
  ['cleo', { firstName: 'Cleo', lastName: 'Star', nationality: 'FR' }, { position: 'forward', jerseyNumber: 7 }, 'female'],
]) {
  const p = await makePlayer(name, { gender });
  await api('PATCH', `${U}/me`, p.tok, { nationality: country, ...data });
  await api('PATCH', `${U}/players/me`, p.tok, player);
  people[name] = p;
}
const { axel, bea_x: bea, cleo } = people;
const ids = [axel, bea, cleo].map((p) => p.id);
const noPlayer = await makePlayer('nop', { profile: false });
const list = (query, who) => api('GET', `${U}/?${query}`, who?.tok);
/** 'axel,cleo': the usernames in the order of the answer, without the tag */
const names = async (query, who) => {
  const r = await list(query, who);
  return r.body.items?.map((u) => u.username.replace(`_${tag}`, '')).join() ?? show(r);
};
const expectNames = async (title, query, expected, who) => {
  const got = await names(query, who);
  check(title, got === expected, got);
};
let r;

console.log('\n# GET /');
await expectNames('by username, newest first', `search=_${tag}&ids=${ids}`, 'cleo,bea_x,axel');
await expectNames('by first or last name, any case', `search=${nameTag.toUpperCase()}&nationality=${encodeURIComponent(country)}`, 'bea_x,axel');
await expectNames('"_" is a character, not a wildcard', `search=a_x&ids=${ids}`, 'bea_x');
await expectNames('"%" too', `search=%25&ids=${ids}`, '');
await expectNames('nationality, any case', `nationality=${encodeURIComponent(country.toUpperCase())}`, 'bea_x,axel');
await expectNames('sort=username: A to Z', `ids=${ids}&sort=username`, 'axel,bea_x,cleo');
await expectNames('sort=username&order=desc', `ids=${ids}&sort=username&order=desc`, 'cleo,bea_x,axel');
await expectNames('sort=createdAt&order=asc', `ids=${ids}&sort=createdAt&order=asc`, 'axel,bea_x,cleo');
await expectNames('page 2 of 2', `ids=${ids}&sort=username&limit=2&page=2`, 'cleo');
await expectNames('gender: users whose player profile has it', `ids=${ids}&gender=female`, 'cleo,bea_x');
await expectNames('gender with a search', `search=${nameTag}&nationality=${encodeURIComponent(country)}&gender=male`, 'axel');
await expectNames('a user without a player profile has none', `ids=${[...ids, noPlayer.id]}&gender=male`, 'axel');
r = await list(`ids=${ids}&limit=2`);
check('{items, total, page, limit}', r.body.total === 3 && r.body.page === 1 && r.body.limit === 2 && r.body.items.length === 2, show(r));
r = await list('');
check('20 per page by default', r.body.limit === 20 && r.body.items.length === 20, `limit ${r.body.limit}`);
for (const [bad, field] of [['ids=abc', 'ids'], ['gender=other', 'gender'], ['sort=email', 'sort'], ['order=up', 'order'], ['status=x', 'status'], ['limit=51', 'limit'], ['page=0', 'page'], ['page=99999999999999999999', 'page']]) {
  r = await list(bad);
  check(`${bad} -> 400`, is(r, 400, 'invalid_input') && r.body.details.fields[field], show(r));
}

console.log('\n# batch of ids');
const everyone = (await list('limit=50')).body.items.map((u) => u.id);
r = await list(`ids=${everyone}`);
check('50 ids come back on one page, without a limit', everyone.length === 50 && r.body.items?.length === 50, show(r).slice(0, 100));
r = await list(`ids=${everyone},${randomUUID()}`);
check('51 ids -> 400', is(r, 400, 'invalid_input') && r.body.details.fields.ids, show(r));
r = await list(`ids=${axel.id},${randomUUID()}`);
check('unknown ids are left out', r.body.total === 1 && r.body.items[0].id === axel.id, show(r));
r = await list('ids=');
check('an empty list gives nobody, not everybody', r.status === 200 && r.body.total === 0, show(r).slice(0, 100));

console.log('\n# GET /players');
const players = async (query) => (await api('GET', `${U}/players?${query}`)).body.items?.map((p) => p.jerseyNumber).join();
check('search by name, newest first', (await players(`search=${tag}&limit=3`)) === '7,9,1', await players(`search=${tag}&limit=3`));
check('a word nobody has', (await players('search=zzzzzzzzzz')) === '');
check('position', (await players(`search=${tag}&position=forward`)) === '7,9');
check('sort=jerseyNumber', (await players(`search=${tag}&sort=jerseyNumber`)) === '1,7,9');
check('sort=jerseyNumber&order=desc', (await players(`search=${tag}&sort=jerseyNumber&order=desc`)) === '9,7,1');
r = await api('GET', `${U}/players?position=coach`);
check('unknown position -> 400', is(r, 400, 'invalid_input'), show(r));

console.log('\n# GET /friends?search');
for (const other of [axel, bea]) {
  const { body } = await api('POST', `${U}/friends/requests`, cleo.tok, { addresseeId: other.id });
  await api('PATCH', `${U}/friends/requests/${body.id}/accept`, other.tok);
}
r = await api('GET', `${U}/friends?search=a_x`, cleo.tok);
check('"_" is a character here too', r.body.total === 1 && r.body.items[0].friend.id === bea.id, show(r));

console.log('\n# deleted users');
await api('DELETE', `${U}/${axel.id}`, admin.tok);
await expectNames('gone from the list', `ids=${ids}&sort=username`, 'bea_x,cleo');
await expectNames('and from a gender search', `ids=${ids}&gender=male`, '');
check('and from the players', (await players(`search=${tag}&sort=jerseyNumber`)) === '7,9');
await expectNames('an admin finds them with status=deleted', `ids=${ids}&status=deleted`, 'axel', admin);
check('a player cannot -> 403', is(await list('status=deleted', bea), 403, 'forbidden'));
check('a guest cannot -> 403', is(await list('status=deleted'), 403, 'forbidden'));
await expectNames('status=active is for everybody', `ids=${ids}&sort=username&status=active`, 'bea_x,cleo');

finish();
