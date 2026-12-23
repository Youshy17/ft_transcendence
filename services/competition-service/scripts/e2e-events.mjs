// RabbitMQ: every competition.* event (who is notified, which data), and results coming from match-service.
// Run: node services/competition-service/scripts/e2e-events.mjs
import { randomUUID } from 'node:crypto';
import { api, approvedTeam, C, check, finish, inDays, makeAdmin, makePlayers, openTournament, rabbitTap, show, sleep, tag } from './e2e-lib.mjs';

const admin = makeAdmin();
const [p1, p2, p3, p4, p5, mod] = await makePlayers('ev', 6);
const post = (p, who, body) => api('POST', `${C}${p}`, who?.tok, body);
const patch = (p, who, body) => api('PATCH', `${C}${p}`, who?.tok, body);
const del = (p, who) => api('DELETE', `${C}${p}`, who?.tok);
const get = (p) => api('GET', `${C}${p}`);
const tap = await rabbitTap();
const all = new Set();
const ids = (...who) => who.map((x) => x.id).sort().join();

/** the events caused by one action: exact keys, in order */
async function expectEvents(name, keys, test = () => true) {
  const msgs = (await tap.take()).filter((m) => m.key.startsWith('competition.'));
  msgs.forEach((m) => all.add(m.key));
  const got = msgs.map((m) => m.key.replace('competition.', ''));
  const ev = msgs.map((m) => m.event);
  let ok = false; try { ok = test(...ev); } catch { /* ok stays false */ }
  check(name, got.join() === keys.join() && ok, JSON.stringify(msgs).slice(0, 900));
  return ev;
}
const notified = (e) => [...e.notify].sort().join();
let r;

console.log('\n# tournaments');
const base = { name: `Events ${tag}`, format: 'single_elimination', gender: 'mixed', startDate: inDays(9), registrationDeadline: inDays(5), maxPlayersPerTeam: 3, halfDurationMinutes: 25 };
const draft = (await post('/tournaments', admin, base)).body;
await expectEvents('tournament_created, with the full envelope', ['tournament_created'], (e) =>
  e.tournamentId === draft.id && e.name === base.name && e.v === 1 && e.eventId && e.occurredAt && e.actorId === admin.id && notified(e) === ids(admin));
await patch(`/tournaments/${draft.id}`, admin, { description: 'x', seeding: 'manual' });
await expectEvents('tournament_updated lists the fields', ['tournament_updated'], (e) => e.fields.sort().join() === 'description,seeding');
await del(`/tournaments/${draft.id}`, admin);
await expectEvents('tournament_deleted', ['tournament_deleted'], (e) => e.tournamentId === draft.id);
await post('/tournaments', admin, { ...base, minTeams: 9, maxTeams: 3 });
await expectEvents('a refused request publishes nothing', []);

const t = (await post('/tournaments', admin, { ...base, seeding: 'manual' })).body;
const T = `/tournaments/${t.id}`;
await post(`${T}/open`, admin);
await expectEvents('tournament_approved on the first opening', ['tournament_created', 'tournament_approved'], (_, e) =>
  e.format === 'single_elimination' && e.startDate === t.startDate && e.registrationDeadline === t.registrationDeadline && 'endDate' in e);
await post(`${T}/close-registration`, admin);
await post(`${T}/open`, admin);
await expectEvents('closing and reopening: tournament_updated', ['tournament_updated', 'tournament_updated'], (a, b) => a.fields[0] === 'status' && b.fields[0] === 'status');

console.log('\n# teams and requests');
const A = (await post(`${T}/teams`, p1, { name: 'Alpha', inviteUserIds: [p2.id] })).body;
await expectEvents('team_created, then one team_request_created per invite', ['team_created', 'team_request_created'], (c, i) =>
  c.teamId === A.id && c.name === 'Alpha' && c.leaderId === p1.id && notified(c) === ids(p1) && i.type === 'invite' && i.userId === p2.id && notified(i) === ids(p2));
const B = (await post(`${T}/teams`, p3, { name: 'Bravo' })).body;
const join = (await post(`/teams/${B.id}/join-requests`, p2, {})).body;
await expectEvents('a join request notifies the leader', ['team_created', 'team_request_created'], (_, j) => j.type === 'join' && j.requestId === join.id && notified(j) === ids(p3));
const inv = (await api('GET', `${C}/requests/mine?status=pending&type=invite`, p2.tok)).body[0];
await post(`/requests/${inv.id}/accept`, p2);
await expectEvents('accept: answered, joined, and the other request is cancelled', ['team_request_answered', 'team_member_joined', 'team_request_answered'], (a, j, c) =>
  a.status === 'accepted' && notified(a) === ids(p1) && j.userId === p2.id && notified(j) === ids(p1, p2) && c.status === 'cancelled' && c.requestId === join.id && notified(c) === ids(p3));
const j4 = (await post(`/teams/${A.id}/join-requests`, p4, {})).body;
await post(`/requests/${j4.id}/reject`, p1);
await expectEvents('reject a join request: the player is told', ['team_request_created', 'team_request_answered'], (_, a) => a.status === 'rejected' && notified(a) === ids(p4));
await patch(`/teams/${A.id}`, p1, { captainId: p2.id });
await expectEvents('team_updated goes to the members', ['team_updated'], (e) => e.captainId === p2.id && e.name === 'Alpha' && notified(e) === ids(p1, p2));
await del(`/teams/${A.id}/members/${p2.id}`, p1);
await expectEvents('removed by the leader', ['team_member_left'], (e) => e.removedById === p1.id && e.userId === p2.id && notified(e) === ids(p1, p2));
const i2 = (await post(`/teams/${A.id}/invites`, p1, { userId: p2.id })).body;
await post(`/requests/${i2.id}/accept`, p2);
await tap.take();
await post(`/teams/${A.id}/submit`, p1);
await expectEvents('team_submitted', ['team_submitted'], (e) => e.leaderId === p1.id && notified(e) === ids(p1));
await post(`/teams/${A.id}/reject`, admin, { reason: 'logo' });
await expectEvents('team_rejected with the reason', ['team_rejected'], (e) => e.reason === 'logo' && notified(e) === ids(p1));
await post(`/teams/${A.id}/submit`, p1);
await post(`/teams/${A.id}/approve`, admin);
await expectEvents('team_registered carries name and players', ['team_submitted', 'team_registered'], (_, e) => e.name === 'Alpha' && e.players.join() === [p1.id, p2.id].join() && notified(e) === ids(p1, p2) && e.actorId === admin.id);
await post(`/teams/${A.id}/withdraw`, p1);
await expectEvents('team_withdrawn', ['team_withdrawn'], (e) => e.teamId === A.id && notified(e) === ids(p1, p2));
await post(`/teams/${A.id}/submit`, p1); await post(`/teams/${A.id}/approve`, admin); await tap.take();
await post(`/teams/${A.id}/reject`, admin, {});
await expectEvents('rejecting an approved team also says team_withdrawn (stats)', ['team_rejected', 'team_withdrawn']);
await post(`/teams/${A.id}/submit`, p1); await post(`/teams/${A.id}/approve`, admin);
const D = (await post(`${T}/teams`, p5, { name: 'Delta' })).body;
await tap.take();
await del(`/teams/${D.id}`, p5);
await expectEvents('team_deleted', ['team_deleted'], (e) => e.teamId === D.id && notified(e) === ids(p5));

console.log('\n# moderators, seeds, start');
await post(`${T}/moderators`, admin, { userId: mod.id });
await del(`${T}/moderators/${mod.id}`, admin);
await expectEvents('moderator_assigned, moderator_removed', ['moderator_assigned', 'moderator_removed'], (a, b) => notified(a) === ids(mod) && notified(b) === ids(mod) && a.userId === mod.id);
await post(`/teams/${B.id}/submit`, p3); await post(`/teams/${B.id}/approve`, admin);
const E3 = await approvedTeam(admin, t.id, p4, 'Echo');
await tap.take();
await patch(`${T}/seeds`, admin, { seeds: [A, B, E3].map((x, i) => ({ teamId: x.id, seed: i + 1 })) });
await expectEvents('seeds: tournament_updated', ['tournament_updated'], (e) => e.fields[0] === 'seeds');
await post(`${T}/close-registration`, admin); await tap.take();
await post(`${T}/start`, admin);
const fx = (await get(`${T}/fixtures`)).body;
const semi = fx.find((f) => f.status === 'scheduled'), final = fx.find((f) => f.round === 2);
await expectEvents('start: tournament_started, then fixture_ready for the one playable match', ['tournament_started', 'fixture_ready'], (s, f) =>
  notified(s) === ids(p1, p2, p3, p4) && f.fixtureId === semi.id && f.knockout === true && f.round === 1 && f.homeTeamId === semi.homeTeamId && f.scheduledAt === null && f.halfDurationMinutes === 25 && notified(f) === ids(p3, p4));
const when = inDays(12);
await patch(`/fixtures/${final.id}/schedule`, admin, { scheduledAt: when });
await expectEvents('fixture_scheduled', ['fixture_scheduled'], (e) => e.fixtureId === final.id && e.scheduledAt === when && notified(e) === ids(p1, p2));

console.log('\n# results from match-service');
const status = async (f) => (await get(`/fixtures/${f.id}`)).body;
const envelope = (data) => ({ eventId: randomUUID(), v: 1, occurredAt: new Date().toISOString(), actorId: mod.id, notify: [], tournamentId: t.id, ...data });
tap.publish('match.started', envelope({ matchId: semi.id, homeTeamId: semi.homeTeamId, awayTeamId: semi.awayTeamId, lineups: {} }));
await tap.take();
check('match.started -> live', (await status(semi)).status === 'live');
r = await patch(`/fixtures/${semi.id}/schedule`, admin, { scheduledAt: when });
check('a live match cannot be rescheduled', r.status === 409 && r.body.error === 'fixture_locked');

// messages that can't be applied are dropped, and don't block the next one
tap.publishRaw('match.finished', '{broken');
tap.publish('match.finished', envelope({ matchId: randomUUID(), homeScore: 1, awayScore: 0 }));
tap.publish('match.finished', envelope({ matchId: semi.id, homeScore: 'two', awayScore: 0 }));
tap.publish('match.finished', envelope({ matchId: semi.id, homeScore: 1, awayScore: 1, winnerTeamId: null, decidedBy: 'regular' }));
tap.publish('match.finished', envelope({ matchId: semi.id, homeTeamId: semi.awayTeamId, awayTeamId: semi.homeTeamId, homeScore: 1, awayScore: 0 }));
await tap.take();
check('5 bad results dropped, the match is still live', (await status(semi)).status === 'live');

const done = envelope({ matchId: semi.id, homeTeamId: semi.homeTeamId, awayTeamId: semi.awayTeamId, homeScore: 1, awayScore: 1, winnerTeamId: semi.awayTeamId, decidedBy: 'penalties', penaltiesHome: 3, penaltiesAway: 4, finishedAt: new Date().toISOString() });
tap.publish('match.finished', done);
await expectEvents('match.finished -> the final is ready, with its date', ['fixture_ready'], (e) => e.fixtureId === final.id && e.awayTeamId === semi.awayTeamId && e.scheduledAt === when && e.actorId === mod.id);
let s = await status(semi);
check('result saved, won on penalties', s.status === 'finished' && s.homeScore === 1 && s.decidedBy === 'penalties' && s.winnerTeamId === semi.awayTeamId, JSON.stringify(s));
tap.publish('match.finished', done);
tap.publish('match.started', envelope({ matchId: semi.id }));
await expectEvents('the same event again, or a late match.started, changes nothing', []);
check('still finished', (await status(semi)).status === 'finished');

tap.publish('match.finished', envelope({ matchId: final.id, homeScore: 2, awayScore: 0, winnerTeamId: A.id, decidedBy: 'regular' }));
await expectEvents('final (without match.started) -> tournament_completed', ['tournament_completed'], (e) => e.winnerTeamId === A.id && notified(e) === ids(p1, p2, p3, p4));
r = await get(T);
check('Alpha is the champion', r.body.status === 'completed' && r.body.winnerTeamId === A.id, show(r));

console.log('\n# cancel');
const c = await openTournament(admin, { name: `Cancel ${tag}` });
await approvedTeam(admin, c.id, p1, 'One'); await approvedTeam(admin, c.id, p2, 'Two');
await post(`/tournaments/${c.id}/teams`, p3, { name: 'Three', inviteUserIds: [p4.id] });
await post(`/tournaments/${c.id}/close-registration`, admin); await tap.take();
await post(`/tournaments/${c.id}/cancel`, admin);
await expectEvents('tournament_cancelled goes to every team; open invites are closed', ['tournament_cancelled', 'team_request_answered'], (e, a) => notified(e) === ids(p1, p2, p3) && a.status === 'cancelled' && notified(a) === ids(p3, p4));

check(`all 22 event types seen`, all.size === 22, `${all.size}: ${[...all].join()}`);
tap.close();
await sleep(200);
finish();
