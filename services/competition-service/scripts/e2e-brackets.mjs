// Running tournaments: a 5-team knockout (byes, manual seeds) and a 4-team league, to the champion.
// Run: node services/competition-service/scripts/e2e-brackets.mjs
import { randomUUID } from 'node:crypto';
import { api, approvedTeam, C, check, finish, inDays, internal, is, makeAdmin, makePlayers, openTournament, show, tag } from './e2e-lib.mjs';

const admin = makeAdmin();
const players = await makePlayers('br', 8);
const [p1, p2, p3, p4, p5, p6, mod, outsider] = players;
const post = (p, who, body) => api('POST', `${C}${p}`, who?.tok, body);
const patch = (p, who, body) => api('PATCH', `${C}${p}`, who?.tok, body);
const get = (p, who) => api('GET', `${C}${p}`, who?.tok);
let r;

console.log('\n# knockout with 5 teams: before the start');
const cup = await openTournament(admin, { name: `Knockout ${tag}`, seeding: 'random', minTeams: 5 });
const K = `/tournaments/${cup.id}`;
const teams = [];
for (const [i, p] of [p1, p2, p3, p4].entries()) teams.push(await approvedTeam(admin, cup.id, p, `Seed ${i + 1}`));
const ids = teams.map((t) => t.id);
r = await get(`${K}/bracket`);
check('bracket is empty before the start', r.status === 200 && r.body.rounds.length === 0, show(r));
r = await get(`${K}/standings`);
check('a knockout has no standings -> 409 not_a_league', is(r, 409, 'not_a_league'));
r = await post(`${K}/start`, admin);
check('start while registration is open -> 409 invalid_transition', is(r, 409, 'invalid_transition'), show(r));
r = await patch(`${K}/seeds`, admin, { seeds: [{ teamId: ids[0], seed: 1 }] });
check('seeds while seeding is random -> 409 seeding_not_manual', is(r, 409, 'seeding_not_manual'), show(r));
r = await patch(K, admin, { seeding: 'manual' });
check('seeding can change after registration opened', r.status === 200 && r.body.seeding === 'manual', show(r));

const fifth = (await post(`${K}/teams`, p5, { name: 'Seed 5' })).body;
await post(`/teams/${fifth.id}/submit`, p5);
const forming = (await post(`${K}/teams`, p6, { name: 'Never ready', inviteUserIds: [outsider.id] })).body;
r = await patch(`${K}/seeds`, admin, { seeds: [{ teamId: fifth.id, seed: 1 }] });
check('seed for a pending team -> 422 team_not_approved', is(r, 422, 'team_not_approved'), show(r));
r = await patch(`${K}/seeds`, admin, { seeds: [{ teamId: ids[0], seed: 1 }, { teamId: ids[1], seed: 1 }] });
check('same seed twice -> 400', is(r, 400, 'invalid_input'), show(r));
r = await patch(`${K}/seeds`, p1, { seeds: [] });
check('player cannot set seeds -> 403', is(r, 403, 'forbidden'));
await post(`${K}/close-registration`, admin);
r = await post(`${K}/start`, admin);
check('start with a pending team -> 409 teams_pending + its name', is(r, 409, 'teams_pending') && r.body.details.teams[0].name === 'Seed 5', show(r));
await post(`/teams/${fifth.id}/reject`, admin, { reason: 'late' });
r = await post(`${K}/start`, admin);
check('4 of 5 teams -> 422 not_enough_teams', is(r, 422, 'not_enough_teams') && r.body.details.actual === 4, show(r));
await post(`${K}/open`, admin);
await post(`/teams/${fifth.id}/submit`, p5);
await post(`${K}/close-registration`, admin);
await post(`/teams/${fifth.id}/approve`, admin);
ids.push(fifth.id);
r = await patch(`${K}/seeds`, admin, { seeds: ids.slice(0, 4).map((teamId, i) => ({ teamId, seed: i + 1 })) });
check('seeds set; the team without a seed comes last', r.status === 200 && r.body.map((t) => t.seed).join() === '1,2,3,4,' && r.body[4].id === ids[4], show(r));
r = await post(`${K}/start`, p1);
check('player cannot start -> 403', is(r, 403, 'forbidden'));

console.log('\n# start');
const race = await Promise.all([post(`${K}/start`, admin), post(`${K}/start`, admin), post(`/teams/${ids[4]}/withdraw`, p5)]);
const started = race.slice(0, 2).filter((x) => x.status === 200);
// either the start came first (withdraw refused), or the withdraw did (start refused: 4 teams)
if (started.length === 0) {
  check('withdraw won the race: both starts refused', race[2].status === 200 && race[0].status === 422, race.map(show).join(' '));
  await post(`${K}/open`, admin); await post(`/teams/${ids[4]}/submit`, p5); await post(`${K}/close-registration`, admin);
  await post(`/teams/${ids[4]}/approve`, admin); await post(`${K}/start`, admin);
} else {
  check('started once; the late withdraw is refused', started.length === 1 && is(race[2], 409, 'tournament_started'), race.map(show).join(' '));
}
r = await get(K);
check('tournament is in_progress with startedAt', r.body.status === 'in_progress' && r.body.startedAt, show(r));
r = await api('GET', `${C}/requests/mine`, outsider.tok);
check('open invites were cancelled by the start', r.body[0]?.status === 'cancelled', show(r));
r = await post(`/teams/${ids[0]}/reject`, admin, {});
check('reject after the start -> 409', is(r, 409, 'tournament_started'));
r = await api('DELETE', `${C}/teams/${ids[0]}`, p1.tok);
check('disband after the start -> 409', is(r, 409, 'tournament_started'));

let b = (await get(`${K}/bracket`)).body;
check('guest reads the bracket: Quarter-finals, Semi-finals, Final', b.rounds.map((x) => x.name).join() === 'Quarter-finals,Semi-finals,Final');
check('4 + 2 + 1 fixtures', b.rounds.map((x) => x.fixtures.length).join() === '4,2,1');
const byes = b.rounds[0].fixtures.filter((f) => f.status === 'bye');
check('seeds 1, 2 and 3 have a bye', byes.map((f) => f.winnerTeamId).sort().join() === ids.slice(0, 3).sort().join(), JSON.stringify(byes.map((f) => f.homeTeam?.name)));
const first = b.rounds[0].fixtures.find((f) => f.status === 'scheduled');
check('seed 4 plays the unseeded team', [first.homeTeam.name, first.awayTeam.name].sort().join() === 'Seed 4,Seed 5');
const [semi1, semi2] = b.rounds[1].fixtures;
const final = b.rounds[2].fixtures[0];
check('semi 1 waits for that winner; semi 2 (2 v 3) is ready', semi1.status === 'waiting' && semi1.homeTeam.name === 'Seed 1' && semi1.awayTeam === null && semi2.status === 'scheduled');
check('no date until scheduled', b.rounds.every((x) => x.fixtures.every((f) => f.scheduledAt === null)));

console.log('\n# schedule');
await api('POST', `${C}${K}/moderators`, admin.tok, { userId: mod.id });
r = await patch(`/fixtures/${first.id}/schedule`, p1, { scheduledAt: inDays(11) });
check('player cannot schedule -> 403 not_moderator', is(r, 403, 'not_moderator'), show(r));
r = await patch(`/fixtures/${first.id}/schedule`, mod, { scheduledAt: inDays(11) });
check('moderator schedules a match', r.status === 200 && r.body.scheduledAt, show(r));
r = await patch(`/fixtures/${final.id}/schedule`, admin, { scheduledAt: inDays(20) });
check('admin schedules the final before its teams are known', r.status === 200 && r.body.status === 'waiting');
r = await patch(`/fixtures/${first.id}/schedule`, mod, { scheduledAt: inDays(-1) });
check('date in the past -> 422 date_in_past', is(r, 422, 'date_in_past'));
r = await patch(`/fixtures/${first.id}/schedule`, mod, { scheduledAt: 'tomorrow' });
check('not a date -> 400', is(r, 400, 'invalid_input'), show(r));
r = await patch(`/fixtures/${byes[0].id}/schedule`, mod, { scheduledAt: inDays(11) });
check('a bye cannot be scheduled -> 409 fixture_locked', is(r, 409, 'fixture_locked'));
r = await patch(`/fixtures/${randomUUID()}/schedule`, mod, { scheduledAt: inDays(11) });
check('unknown fixture -> 404', is(r, 404, 'fixture_not_found'));

console.log('\n# results');
const result = (f, body, who = admin) => post(`/fixtures/${f.id}/result`, who, body);
r = await result(first, { homeScore: 1, awayScore: 0 }, mod);
check('moderator cannot enter a result by hand -> 403', is(r, 403, 'forbidden'));
r = await result(final, { homeScore: 1, awayScore: 0 });
check('result for a waiting match -> 409 fixture_not_ready', is(r, 409, 'fixture_not_ready'));
r = await result(first, { homeScore: 1, awayScore: 1 });
check('level knockout without a winner -> 422 knockout_needs_winner', is(r, 422, 'knockout_needs_winner'), show(r));
r = await result(first, { homeScore: -1, awayScore: 1 });
check('negative score -> 400', is(r, 400, 'invalid_input'));
r = await result(first, { homeScore: 1, awayScore: 1, winnerTeamId: ids[4] });
check('won on penalties', r.status === 200 && r.body.status === 'finished' && r.body.decidedBy === 'penalties' && r.body.winnerTeamId === ids[4], show(r));
r = await result(first, { homeScore: 3, awayScore: 1 });
check('second result -> 409 fixture_finished', is(r, 409, 'fixture_finished'));
r = await get(`/fixtures/${semi1.id}`);
check('the winner moved to semi 1, now scheduled', r.body.status === 'scheduled' && r.body.awayTeamId === ids[4], show(r));
// both semis at the same moment
const semis = await Promise.all([result(semi1, { homeScore: 0, awayScore: 2 }), result(semi2, { homeScore: 2, awayScore: 1 })]);
check('both semis finished at once', semis.every((x) => x.status === 200), semis.map(show).join(' '));
r = await get(`/fixtures/${final.id}`);
check('final: Seed 5 v Seed 2, date kept', r.body.status === 'scheduled' && r.body.homeTeam.name === 'Seed 5' && r.body.awayTeam.name === 'Seed 2' && r.body.scheduledAt, show(r));
r = internal('match-service', `http://competition-service:3003/internal/fixtures/${final.id}`);
check('internal fixture has the contract fields', r.status === 200 && r.body.knockout === true && r.body.homeTeamId === ids[4] && r.body.round === 3 && r.body.halfDurationMinutes === 45
  && r.body.nextFixtureId === null && r.body.tournamentStatus === 'in_progress' && Object.keys(r.body).length === 11, JSON.stringify(r));
r = await get(`${K}/fixtures?status=finished`);
check('filter fixtures by status', r.body.length === 3 && r.body.every((f) => f.status === 'finished'), show(r));
r = await get(`${K}/fixtures?round=2`);
check('filter fixtures by round', r.body.length === 2);
r = await result(final, { homeScore: 4, awayScore: 3 });
check('final played', r.status === 200);
r = await get(K);
check('tournament completed, Seed 5 is the champion', r.body.status === 'completed' && r.body.winnerTeamId === ids[4] && r.body.completedAt, show(r));
r = await post(`${K}/cancel`, admin);
check('a completed tournament cannot be cancelled -> 409', is(r, 409, 'invalid_transition'));

console.log('\n# league with 4 teams');
const lg = await openTournament(admin, { name: `League ${tag}`, format: 'round_robin', endDate: inDays(40) });
const L = `/tournaments/${lg.id}`;
const name = {};
for (const [i, p] of [p1, p2, p3, p4].entries()) name[(await approvedTeam(admin, lg.id, p, 'ABCD'[i].repeat(3))).id] = 'ABCD'[i];
await post(`${L}/close-registration`, admin);
r = await post(`${L}/start`, admin);
check('league starts', r.status === 200 && r.body.status === 'in_progress', show(r));
b = (await get(`${L}/bracket`)).body;
check('3 rounds of 2 matches, all scheduled', b.rounds.map((x) => `${x.name}:${x.fixtures.length}`).join() === 'Round 1:2,Round 2:2,Round 3:2' && b.rounds.every((x) => x.fixtures.every((f) => f.status === 'scheduled')));
r = await get(`${L}/standings`);
check('standings before any match: 4 rows at 0', r.body.length === 4 && r.body.every((x) => x.points === 0 && x.played === 0), show(r));
// A beats everyone, B beats C and D, C draws D
const goals = { A: 3, B: 2, C: 1, D: 1 };
const all = b.rounds.flatMap((x) => x.fixtures);
r = await result(all.find((f) => goals[name[f.homeTeamId]] === goals[name[f.awayTeamId]]), { homeScore: 1, awayScore: 1 });
check('a league match can be a draw', r.status === 200 && r.body.winnerTeamId === null && r.body.decidedBy === 'regular', show(r));
for (const f of all) {
  const [h, a] = [goals[name[f.homeTeamId]], goals[name[f.awayTeamId]]];
  if (h !== a) await result(f, { homeScore: h, awayScore: a });
}
r = await get(`${L}/standings`);
check('final table A, B, C, D with 9, 6, 1, 1 points', r.body.map((x) => `${name[x.teamId]}${x.points}`).join() === 'A9,B6,C1,D1' && r.body[0].rank === 1 && r.body[0].teamName === 'AAA', show(r));
r = await get(L);
check('league completed, A is the champion', r.body.status === 'completed' && name[r.body.winnerTeamId] === 'A', show(r));

console.log('\n# cancel while running');
const cx = await openTournament(admin, { name: `Cancelled ${tag}` });
for (const [i, p] of [p1, p2, p3, p4].entries()) await approvedTeam(admin, cx.id, p, `Team ${i}`);
await post(`/tournaments/${cx.id}/close-registration`, admin);
await post(`/tournaments/${cx.id}/start`, admin);
const f0 = (await get(`/tournaments/${cx.id}/fixtures?round=1`)).body[0];
await result(f0, { homeScore: 1, awayScore: 0 });
r = await post(`/tournaments/${cx.id}/cancel`, admin);
check('cancelled', r.status === 200 && r.body.status === 'cancelled');
r = await get(`/tournaments/${cx.id}/fixtures`);
check('the played match keeps its result, the others are cancelled', r.body.map((f) => f.status).sort().join() === 'cancelled,cancelled,finished', show(r));
r = await result(r.body.find((f) => f.status === 'cancelled'), { homeScore: 1, awayScore: 0 });
check('result after cancel -> 409', is(r, 409, 'tournament_not_in_progress'));

console.log('\n# half length (halfDurationMinutes)');
const halves = { name: `Halves ${tag}`, format: 'single_elimination', gender: 'mixed', startDate: inDays(10), registrationDeadline: inDays(5) };
r = await post('/tournaments', admin, halves);
check('left out -> 45', r.status === 201 && r.body.halfDurationMinutes === 45, show(r));
const hid = r.body.id;
const H = `/tournaments/${hid}`;
for (const bad of [0, 46, 1.5, 'abc']) {
  r = await post('/tournaments', admin, { ...halves, halfDurationMinutes: bad });
  check(`${JSON.stringify(bad)} -> 400 invalid_input`, is(r, 400, 'invalid_input') && r.body.details.fields.halfDurationMinutes, show(r));
}
r = await post('/tournaments', admin, { ...halves, name: `Halves 45 ${tag}`, halfDurationMinutes: 45 });
check('45 is the maximum: accepted', r.status === 201 && r.body.halfDurationMinutes === 45, show(r));
await api('DELETE', `${C}/tournaments/${r.body.id}`, admin.tok);
r = await patch(H, admin, { halfDurationMinutes: null });
check('null -> 400 invalid_input', is(r, 400, 'invalid_input') && r.body.details.fields.halfDurationMinutes, show(r));
r = await patch(H, admin, { halfDurationMinutes: 1 });
check('1 is the minimum: accepted', r.status === 200 && r.body.halfDurationMinutes === 1, show(r));
await post(`${H}/open`, admin);
r = await patch(H, admin, { halfDurationMinutes: 20 });
check('can still change while registration is open', r.status === 200 && r.body.halfDurationMinutes === 20, show(r));
await approvedTeam(admin, hid, p5, 'Half One');
await approvedTeam(admin, hid, p6, 'Half Two');
await post(`${H}/close-registration`, admin);
r = await post(`${H}/start`, admin);
check('started', r.status === 200, show(r));
r = await patch(H, admin, { halfDurationMinutes: 30 });
check('locked once the tournament has started -> 409 tournament_locked', is(r, 409, 'tournament_locked'), show(r));
const [halfFixture] = (await get(`${H}/fixtures`)).body;
r = internal('match-service', `http://competition-service:3003/internal/fixtures/${halfFixture.id}`);
check('the internal fixture gives match-service the value: 20', r.status === 200 && r.body.halfDurationMinutes === 20, JSON.stringify(r));
r = await get(H);
check('the tournament still says 20', r.body.halfDurationMinutes === 20 && r.body.status === 'in_progress', show(r));

finish();
