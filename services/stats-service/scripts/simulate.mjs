// Plays a small tournament by publishing the events of competition-service and match-service on ft.events,
// then checks what the API answers. Useful until match-service publishes its own events.
// Run it INSIDE the container:  docker compose exec -T stats-service node scripts/simulate.mjs
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import amqp from 'amqplib';

const BASE = `http://127.0.0.1:${process.env.PORT ?? 3005}`;
const API = BASE + (process.env.ROUTE_PREFIX ?? '/api/stats');
const DEAD = 'stats.events.dead';

let pass = 0, fail = 0;
const check = (name, cond, got) => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${JSON.stringify(got)?.slice(0, 400) ?? ''}`); }
};
const get = async (path) => {
  const res = await fetch(API + path);
  return { status: res.status, body: await res.json().catch(() => null) };
};

const connection = await amqp.connect(process.env.RABBITMQ_URL);
const channel = await connection.createConfirmChannel();
const send = async (key, data) => {
  const event = { eventId: randomUUID(), v: 1, occurredAt: new Date().toISOString(), actorId: null, notify: [], ...data };
  channel.publish('ft.events', key, Buffer.from(JSON.stringify(event)), { persistent: true, contentType: 'application/json' });
  await channel.waitForConfirms();
  return event;
};
/** events are applied in order: once this marker is visible, everything sent before it was handled */
const settle = async () => {
  const name = `Simulated cup ${randomUUID().slice(0, 8)}`;
  await send('competition.tournament_updated', { tournamentId, name, fields: ['name'] });
  for (let i = 0; i < 100; i++) {
    if ((await get(`/tournaments/${tournamentId}`)).body?.name === name) return;
    await sleep(100);
  }
  throw new Error('stats-service does not consume stats.events (see its logs)');
};

const ids = (n) => Array.from({ length: n }, () => randomUUID());
const [tournamentId, A, B, a1, a2, a3, b1, b2, b3] = ids(9);

console.log('\n# registration');
await send('competition.tournament_approved', { tournamentId, name: 'Simulated cup', format: 'round_robin' });
await send('competition.team_registered', { tournamentId, teamId: A, name: 'Alpha', players: [a1, a2, a3] });
await send('competition.team_registered', { tournamentId, teamId: B, name: 'Beta', players: [b1, b2, b3] });
await send('competition.tournament_started', { tournamentId });
await settle();
let r = await get(`/tournaments/${tournamentId}`);
check('the tournament has 2 teams and no match', r.status === 200 && r.body.status === 'in_progress' && r.body.teams === 2 && r.body.matchesPlayed === 0, r);

console.log('\n# match 1: Alpha 2-1 Beta, with a wrong goal that is undone');
const match = () => {
  const base = { matchId: randomUUID(), tournamentId };
  const teams = { ...base, homeTeamId: A, awayTeamId: B };
  const timeline = (key, data) => send(key, { ...base, matchEventId: randomUUID(), minute: 10, ...data });
  return {
    start: () => send('match.started', { ...teams, lineups: { home: { starters: [a1, a2], bench: [a3] }, away: { starters: [b1, b2], bench: [b3] } } }),
    goal: (teamId, playerId, assistPlayerId = null, ownGoal = false) => timeline('match.goal_scored', { teamId, playerId, assistPlayerId, ownGoal }),
    card: (teamId, playerId, card) => timeline('match.card_given', { teamId, playerId, card }),
    sub: (teamId, playerOutId, playerInId) => timeline('match.substitution', { teamId, playerOutId, playerInId }),
    undo: ({ matchEventId }, type) => send('match.event_deleted', { ...base, matchEventId, type }),
    finish: (homeScore, awayScore, winnerTeamId) => send('match.finished', { ...teams, homeScore, awayScore, winnerTeamId, decidedBy: 'regular' }),
    cancel: () => send('match.cancelled', base),
  };
};
const m1 = match();
await m1.start();
const goal = await m1.goal(A, a1, a2);
await send('match.goal_scored', goal); // the same message again, same eventId
await m1.undo(await m1.goal(B, b2), 'goal');
await m1.goal(B, b1);
await m1.goal(A, b2, null, true); // own goal
await m1.card(B, b2, 'yellow');
await m1.card(B, b2, 'red');
await m1.sub(A, a1, a3);
await settle();
r = await get(`/players/${a1}`);
check('live: the goal counts once, the match not yet', r.body.totals.goals === 1 && r.body.totals.matchesPlayed === 0, r);
await m1.finish(2, 1, A);

console.log('\n# match 2: 0-0; match 3: cancelled');
const m2 = match();
await m2.start();
await m2.finish(0, 0, null);
const m3 = match();
await m3.start();
await m3.goal(A, a1);
await m3.card(A, a1, 'red');
await m3.cancel();
await send('competition.tournament_completed', { tournamentId, winnerTeamId: A });
await settle();

r = await get(`/players/${a1}`);
check('scorer', r.body.totals.goals === 1 && r.body.totals.matchesPlayed === 2 && r.body.totals.starts === 2 && r.body.totals.redCards === 0, r);
r = await get(`/players/${a3}`);
check('substitute: 1 match, 0 starts', r.body.totals.matchesPlayed === 1 && r.body.totals.starts === 0 && r.body.byTournament[0].teamName === 'Alpha', r);
r = await get(`/players/${b2}`);
check('own goal is not a goal', r.body.totals.goals === 0 && r.body.totals.ownGoals === 1 && r.body.totals.yellowCards === 1, r);
r = await get(`/teams/${A}`);
check('Alpha: 1 win, 1 draw', r.body.won === 1 && r.body.drawn === 1 && r.body.lost === 0 && r.body.goalDiff === 1 && r.body.cleanSheets === 1, r);
r = await get(`/teams/${B}`);
check('Beta: 1 loss, 1 draw, cards', r.body.lost === 1 && r.body.drawn === 1 && r.body.yellowCards === 1 && r.body.redCards === 1, r);
r = await get(`/tournaments/${tournamentId}`);
check('summary', r.body.status === 'completed' && r.body.winnerTeamId === A && r.body.matchesPlayed === 2 && r.body.goals === 3 && r.body.goalsPerMatch === 1.5, r);

console.log('\n# lists');
r = await get(`/tournaments/${tournamentId}/top-scorers`);
check('top scorers: the two players with a goal', r.body.length === 2 && r.body.every((p) => p.goals === 1), r);
r = await get(`/tournaments/${tournamentId}/top-assists?limit=1`);
check('top assists', r.body.length === 1 && r.body[0].userId === a2, r);
r = await get(`/tournaments/${tournamentId}/discipline`);
check('discipline', r.body.length === 1 && r.body[0].userId === b2, r);
r = await get(`/tournaments/${tournamentId}/teams?sort=won`);
check('teams', r.body.length === 2 && r.body[0].teamId === A, r);
r = await get(`/players?tournamentId=${tournamentId}&sort=matchesPlayed&limit=4&page=2`);
check('player board, page 2', r.body.total === 6 && r.body.items.length === 2 && r.body.page === 2 && r.body.limit === 4, r);
r = await get('/players');
check('career board', r.status === 200 && r.body.items.every((p) => p.teamId === null), r);

console.log('\n# no event yet: zeros, not 404');
const unknown = randomUUID();
r = await get(`/tournaments/${unknown}`);
check('tournament summary -> 200 with zeros', r.status === 200 && r.body.tournamentId === unknown && r.body.name === null && r.body.status === null
  && r.body.teams === 0 && r.body.matchesPlayed === 0 && r.body.goals === 0 && r.body.goalsPerMatch === 0 && r.body.winnerTeamId === null && r.body.topScorer === null, r);
for (const list of ['teams', 'top-scorers', 'top-assists', 'discipline']) {
  r = await get(`/tournaments/${unknown}/${list}`);
  check(`its ${list} -> 200 []`, r.status === 200 && Array.isArray(r.body) && r.body.length === 0, r);
}
r = await get(`/teams/${unknown}`);
check('team stats -> 200 with zeros', r.status === 200 && r.body.teamId === unknown && r.body.tournamentId === null && r.body.teamName === null
  && r.body.played === 0 && r.body.goalsFor === 0 && r.body.goalDiff === 0, r);

console.log('\n# errors');
const error = async (path, status, code) => { r = await get(path); check(`${path.slice(0, 40)} -> ${status} ${code}`, r.status === status && r.body.error === code && r.body.statusCode === status, r); };
await error('/players/10', 400, 'invalid_input');
await error('/players?sort=salary', 400, 'invalid_input');
await error('/players?limit=51', 400, 'invalid_input');
await error(`/tournaments/${tournamentId}/top-scorers?limit=0`, 400, 'invalid_input');
await error('/nothing-here', 404, 'not_found');

console.log('\n# platform');
r = await get('/health');
check('/health reports postgres and rabbitmq', r.status === 200 && r.body.checks.postgres === 'up' && r.body.checks.rabbitmq === 'up', r);
const metrics = await (await fetch(`${BASE}/metrics`)).text();
check('/metrics has the request durations of the dashboard, by route', metrics.includes('http_request_duration_seconds_count{method="GET",route="/api/stats/players/:userId",status_code="200"}'), metrics.match(/http_request_duration_seconds_count.*/g));

console.log('\n# a message that cannot be valid');
const before = (await channel.checkQueue(DEAD)).messageCount;
const bad = await send('match.goal_scored', { matchId: 12, playerId: 10 });
await settle();
for (let i = 0; i < 20 && (await channel.checkQueue(DEAD)).messageCount === before; i++) await sleep(100);
check(`it waits in ${DEAD}, and the next events still go through`, (await channel.checkQueue(DEAD)).messageCount === before + 1, before);
if (before === 0) {
  const msg = await channel.get(DEAD); // leave the queue as it was
  if (msg && JSON.parse(msg.content.toString()).eventId === bad.eventId) channel.ack(msg);
  else if (msg) channel.nack(msg);
}

await channel.close();
await connection.close();
console.log(`\n${pass} passed, ${fail} failed`);
console.log(`\nTry these ids in /test/stats.html:\n  tournament ${tournamentId}\n  team       ${A}\n  player     ${a1}`);
process.exit(fail ? 1 : 0);
