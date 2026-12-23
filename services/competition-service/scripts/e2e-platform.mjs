// Platform rules: guest access, error format, sorting, and requests that arrive at the same moment.
// Run: node services/competition-service/scripts/e2e-platform.mjs
import { randomUUID } from 'node:crypto';
import { api, C, check, finish, is, makeAdmin, makePlayers, openTournament, show, tag, token } from './e2e-lib.mjs';

const admin = makeAdmin();
const players = await makePlayers('pf', 12);
const [lead, other, ...rest] = players;
let r;

console.log('\n# guests');
const tour = await openTournament(admin, { name: `B platform ${tag}`, maxPlayersPerTeam: 3 });
const draft = (await api('POST', `${C}/tournaments`, admin.tok, {
  name: `A draft ${tag}`, format: 'round_robin', gender: 'mixed', startDate: tour.startDate, registrationDeadline: tour.registrationDeadline,
})).body;
const team = (await api('POST', `${C}/tournaments/${tour.id}/teams`, lead.tok, { name: 'Guests Welcome' })).body;
r = await api('GET', `${C}/tournaments?search=${tag}`);
check('guest lists tournaments, without drafts', r.status === 200 && r.body.total === 1 && r.body.items[0].id === tour.id, show(r));
r = await api('GET', `${C}/tournaments/${tour.id}`);
check('guest reads one tournament', r.status === 200);
r = await api('GET', `${C}/tournaments/${draft.id}`);
check('guest cannot read a draft -> 404', is(r, 404, 'tournament_not_found'), show(r));
r = await api('GET', `${C}/tournaments/${tour.id}/teams`);
check('guest lists teams', r.status === 200 && r.body.total === 1);
r = await api('GET', `${C}/teams/${team.id}`);
check('guest reads one team', r.status === 200 && r.body.members.length === 1);
r = await api('GET', `${C}/teams/mine`);
check('guest on a private route -> 401 missing_token', is(r, 401, 'missing_token'), show(r));
r = await api('GET', `${C}/tournaments`, 'not.a.token');
check('bad token on a guest route -> 401 invalid_token', is(r, 401, 'invalid_token'), show(r));

console.log('\n# rejection reason is private');
await api('POST', `${C}/teams/${team.id}/submit`, lead.tok);
await api('POST', `${C}/teams/${team.id}/reject`, admin.tok, { reason: 'private note' });
const reason = async (tok) => [
  (await api('GET', `${C}/teams/${team.id}`, tok)).body.rejectionReason,
  (await api('GET', `${C}/tournaments/${tour.id}/teams`, tok)).body.items[0].rejectionReason,
];
check('leader and admin see it', [...(await reason(lead.tok)), ...(await reason(admin.tok))].every((x) => x === 'private note'));
check('guests and other players do not', [...(await reason()), ...(await reason(other.tok))].every((x) => x === null));

console.log('\n# error format');
const shape = (x) => Number.isInteger(x.body?.statusCode) && /^[a-z_]+$/.test(x.body.error) && typeof x.body.message === 'string';
r = await api('GET', `${C}/tournaments/abc`);
check('bad uuid -> 400 invalid_input', is(r, 400, 'invalid_input') && shape(r), show(r));
r = await api('GET', `${C}/tournaments?limit=999`);
check('bad query -> 400 with details.fields.limit', is(r, 400, 'invalid_input') && r.body.details.fields.limit.length > 0, show(r));
r = await api('GET', `${C}/tournaments?page=99999999999999999999`);
check('a huge page number -> 400, not 500', is(r, 400, 'invalid_input') && r.body.details.fields.page, show(r));
r = await api('POST', `${C}/tournaments`, admin.tok, { name: 'a\u0000b', format: 'round_robin', gender: 'mixed', startDate: tour.startDate, registrationDeadline: tour.registrationDeadline });
check('a NUL character -> 400, not 500', is(r, 400, 'invalid_input'), show(r));
r = await api('POST', `${C}/tournaments`, admin.tok, '{"name":');
check('broken JSON -> 400 invalid_input', is(r, 400, 'invalid_input') && shape(r), show(r));
r = await api('GET', `${C}/nothing-here`);
check('unknown route -> 404 not_found', is(r, 404, 'not_found') && shape(r), show(r));
r = await api('POST', `${C}/tournaments`, lead.tok, {});
check('wrong role -> 403 forbidden', is(r, 403, 'forbidden') && shape(r), show(r));
r = await api('POST', `${C}/tournaments`, token('none', randomUUID()), {});
check('unknown role in the token -> 403, not 500', is(r, 403, 'forbidden'), show(r));
r = await api('PATCH', `${C}/tournaments/${draft.id}`, admin.tok, { name: null });
check('null for a required field -> 400', is(r, 400, 'invalid_input') && r.body.details.fields.name, show(r));
r = await api('PATCH', `${C}/tournaments/${draft.id}`, admin.tok, { startDate: '2027-W10-1' });
check('date JavaScript cannot read -> 400', is(r, 400, 'invalid_input'), show(r));

console.log('\n# sorting');
const names = async (q) => (await api('GET', `${C}/tournaments?search=${tag}&${q}`, admin.tok)).body.items?.map((t) => t.name[0]).join('');
check('sort=name asc', (await names('sort=name')) === 'AB', await names('sort=name'));
check('sort=name desc', (await names('sort=name&order=desc')) === 'BA');
check('sort=createdAt desc (newest first)', (await names('sort=createdAt&order=desc')) === 'AB');
r = await api('GET', `${C}/tournaments?sort=password`);
check('unknown sort -> 400', is(r, 400, 'invalid_input'));

console.log('\n# at the same moment');
const statuses = (rs) => rs.map((x) => x.status).sort().join(',');
const clean = (rs) => rs.every((x) => x.status < 500);

// one player accepts invites of 4 teams at once
const solo = rest[0];
const leaders = rest.slice(1, 5);
const race = await openTournament(admin, { name: `Race ${tag}`, maxPlayersPerTeam: 2, maxTeams: 2 });
const teams = await Promise.all(leaders.map(async (l, i) =>
  (await api('POST', `${C}/tournaments/${race.id}/teams`, l.tok, { name: `Race ${i}`, inviteUserIds: [solo.id] })).body));
const invites = (await api('GET', `${C}/requests/mine?status=pending`, solo.tok)).body;
let rs = await Promise.all(invites.map((x) => api('POST', `${C}/requests/${x.id}/accept`, solo.tok)));
check('4 invites accepted at once -> exactly one wins', statuses(rs) === '200,409,409,409', statuses(rs));

// two players race for the last place of one team
const target = teams.find((t) => t.id !== rs.find((x) => x.status === 200)?.body.teamId);
const tLead = leaders[teams.indexOf(target)];
const wanting = rest.slice(5, 9);
const joins = await Promise.all(wanting.map((p) => api('POST', `${C}/teams/${target.id}/join-requests`, p.tok, {})));
rs = await Promise.all(joins.map((j) => api('POST', `${C}/requests/${j.body.id}/accept`, tLead.tok)));
check('4 joins accepted at once for 1 place -> one wins', statuses(rs) === '200,409,409,409', statuses(rs));

// accept and submit the same team
const t3 = teams.find((t) => t.id !== target.id && t.leaderId !== solo.id && ![...rs].some((x) => x.body.teamId === t.id));
const l3 = leaders[teams.indexOf(t3)];
const free = wanting[rs.findIndex((x) => x.status !== 200)];
const j3 = await api('POST', `${C}/teams/${t3.id}/join-requests`, free.tok, {});
rs = await Promise.all([
  api('POST', `${C}/teams/${t3.id}/submit`, l3.tok),
  j3.status === 201 ? api('POST', `${C}/requests/${j3.body.id}/accept`, l3.tok) : j3,
]);
check('submit + accept at once -> no server error', clean(rs) && rs[0].status === 200, rs.map(show).join(' '));

// 4 pending teams, 2 places
await Promise.all(teams.map((t, i) => api('POST', `${C}/teams/${t.id}/submit`, leaders[i].tok)));
rs = await Promise.all(teams.map((t) => api('POST', `${C}/teams/${t.id}/approve`, admin.tok)));
check('4 approvals at once for 2 places -> 2 win', statuses(rs) === '200,200,409,409', statuses(rs));

rs = await Promise.all(Array.from({ length: 3 }, () => api('POST', `${C}/tournaments/${race.id}/close-registration`, admin.tok)));
check('close 3 times at once -> one wins', statuses(rs) === '200,409,409', statuses(rs));

finish();
