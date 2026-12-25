// Corrections of finished matches, across match-service, competition-service and stats-service:
// a 4-team knockout run by its organizer, then two leagues run by an admin.
// Matches are really played in match-service (lineups, start, goals, finish).
// Run: node services/competition-service/scripts/e2e-corrections.mjs
import { randomUUID } from 'node:crypto';
import { api, C, check, finish, is, makeAdmin, makePlayers, openTournament, show, sleep, tag, token } from './e2e-lib.mjs';

const M = '/api/matches';
const S = '/api/stats';
const admin = makeAdmin();
const organizer = (() => { const id = randomUUID(); return { id, tok: token('player,organizer', id) }; })();
const otherOrganizer = (() => { const id = randomUUID(); return { id, tok: token('player,organizer', id) }; })();
const [mod, ...players] = await makePlayers('cor', 14); // a moderator and 13 players
let r;

/** asks again until cond(answer) is true, for what other services do after a message */
async function until(fn, cond, ms = 15000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (cond(last)) return last;
    await sleep(250);
  }
  return last;
}

/** an approved team: the leader and the members, who accept the leader's invite */
async function team(owner, tournamentId, members, name) {
  const [leader, ...rest] = members;
  const t = await api('POST', `${C}/tournaments/${tournamentId}/teams`, leader.tok, { name, inviteUserIds: rest.map((p) => p.id) });
  if (t.status !== 201) throw new Error(`team ${name}: ${show(t)}`);
  for (const p of rest) {
    const mine = await api('GET', `${C}/requests/mine?status=pending`, p.tok);
    const invite = mine.body.find((x) => x.teamId === t.body.id);
    const a = await api('POST', `${C}/requests/${invite.id}/accept`, p.tok);
    if (a.status !== 200) throw new Error(`accept ${name}: ${show(a)}`);
  }
  await api('POST', `${C}/teams/${t.body.id}/submit`, leader.tok);
  const ok = await api('POST', `${C}/teams/${t.body.id}/approve`, owner.tok);
  if (ok.status !== 200) throw new Error(`approve ${name}: ${show(ok)}`);
  return { id: t.body.id, name, players: members };
}

const matchOf = (id, who = admin) => api('GET', `${M}/${id}`, who.tok);
const waitMatch = (id) => until(() => matchOf(id), (x) => x.status === 200);
const fixture = (id) => api('GET', `${C}/fixtures/${id}`);
const teamStats = async (id) => (await api('GET', `${S}/teams/${id}`)).body;
const goalsOf = async (p, tournamentId) => (await api('GET', `${S}/players/${p.id}?tournamentId=${tournamentId}`)).body.totals;
const correct = (id, who, body) => api('POST', `${M}/${id}/corrections`, who.tok, body);

/** plays a match in match-service. goals: [team, player, minute][]; lineups: teamId -> {starters, bench} */
async function play(id, who, teamsById, goals, finishBody = {}, lineups = {}) {
  const m = (await waitMatch(id)).body;
  for (const teamId of [m.homeTeamId, m.awayTeamId]) {
    const lineup = lineups[teamId] ?? { starters: teamsById[teamId].players.map((p) => p.id), bench: [] };
    const l = await api('PUT', `${M}/${id}/lineups/${teamId}`, who.tok, lineup);
    if (l.status !== 200) throw new Error(`lineup: ${show(l)}`);
  }
  const s = await api('POST', `${M}/${id}/start`, who.tok);
  if (s.status !== 200) throw new Error(`start: ${show(s)}`);
  const events = [];
  for (const [t, p, minute] of goals) {
    const g = await api('POST', `${M}/${id}/goals`, who.tok, { teamId: t.id, playerId: p.id, minute });
    if (g.status !== 201) throw new Error(`goal: ${show(g)}`);
    events.push(g.body);
  }
  return { m, events, finish: () => api('POST', `${M}/${id}/finish`, who.tok, finishBody) };
}

// ======================================================================
console.log('\n# knockout with 4 teams, run by its organizer');
const ko = await openTournament(organizer, { name: `Corrections ${tag}`, seeding: 'random', minTeams: 4, maxTeams: 4, minPlayersPerTeam: 2 });
const K = `/tournaments/${ko.id}`;
const teams = {};
for (let i = 0; i < 4; i++) {
  const t = await team(organizer, ko.id, players.slice(i * 2, i * 2 + 2), `KO ${'ABCD'[i]}`);
  teams[t.id] = t;
}
await api('POST', `${C}${K}/moderators`, organizer.tok, { userId: mod.id });
await api('POST', `${C}${K}/close-registration`, organizer.tok);
r = await api('POST', `${C}${K}/start`, organizer.tok);
check('knockout started', r.status === 200, show(r));
const bracket = (await api('GET', `${C}${K}/bracket`)).body;
const [s1, s2] = bracket.rounds[0].fixtures;
const final = bracket.rounds[1].fixtures[0];
const [H1, A1, H2, A2] = [s1.homeTeamId, s1.awayTeamId, s2.homeTeamId, s2.awayTeamId].map((id) => teams[id]);
const slot1 = s1.nextSlot === 'home' ? 'homeTeamId' : 'awayTeamId';

console.log('\n# semi-final 1: H1 wins 1-0');
let p = await play(s1.id, organizer, teams, [[H1, H1.players[0], 10]]);
r = await p.finish();
check('semi-final 1 finished 1-0', r.status === 200 && r.body.winnerTeamId === H1.id, show(r));
r = await until(() => fixture(final.id), (x) => x.body[slot1] === H1.id);
check('H1 is in the final (competition)', r.body[slot1] === H1.id, show(r));

console.log('\n# who may correct, and what is checked');
const award = (teamId, reason = 'Team disqualified') => ({ reason, awardedTo: teamId });
r = await correct(s1.id, mod, award(A1.id));
check('a moderator cannot correct -> 403', is(r, 403, 'forbidden'), show(r));
r = await correct(s1.id, otherOrganizer, award(A1.id));
check('another organizer cannot correct -> 403', is(r, 403, 'forbidden'), show(r));
r = await correct(s1.id, H1.players[0], award(A1.id));
check('a player cannot correct -> 403', is(r, 403, 'forbidden'), show(r));
r = await correct(s1.id, organizer, { awardedTo: A1.id });
check('no reason -> 400', is(r, 400, 'invalid_input'), show(r));
r = await correct(s1.id, organizer, { reason: 'nothing' });
check('no change in the body -> 400', is(r, 400, 'invalid_input'), show(r));
r = await correct(s1.id, organizer, { reason: 'same', decidedBy: 'regular' });
check('a correction that changes nothing -> 422 nothing_changed', is(r, 422, 'nothing_changed'), show(r));
r = await correct(s1.id, organizer, award(H2.id));
check('award to a team not in the match -> 422', is(r, 422, 'team_not_in_match'), show(r));
r = await correct(s1.id, organizer, { reason: 'x', removeEventIds: [randomUUID()] });
check('remove an unknown event -> 404', is(r, 404, 'event_not_found'), show(r));
r = await correct(s1.id, organizer, { reason: 'x', addGoals: [{ teamId: H1.id, playerId: A1.players[0].id, minute: 5 }] });
check('a goal by a player not on the pitch for that team -> 422', is(r, 422, 'player_not_on_pitch'), show(r));
r = await correct(s2.id, organizer, award(H2.id));
check('a match that is not finished -> 409', is(r, 409, 'match_not_finished'), show(r));
r = await matchOf(s1.id, organizer);
check('canCorrect is true for the organizer who created it', r.body.canCorrect === true && r.body.canOrganize === true, show(r));
r = await matchOf(s1.id, mod);
check('canCorrect is false for a moderator', r.body.canCorrect === false && r.body.canOrganize === true, show(r));

console.log('\n# award semi-final 1 to A1 while the final waits for its other team');
r = await correct(s1.id, organizer, award(A1.id));
check('awarded: A1 wins 1-0 down', r.status === 200 && r.body.match.winnerTeamId === A1.id && r.body.match.awarded === true
  && r.body.match.homeScore === 1 && r.body.match.correctionReason === 'Team disqualified', show(r));
r = await until(() => fixture(final.id), (x) => x.body[slot1] === A1.id);
check('A1 takes H1\'s place in the final (competition)', r.body[slot1] === A1.id && r.body.status === 'waiting', show(r));
r = await fixture(s1.id);
check('the fixture shows the award and the reason', r.body.winnerTeamId === A1.id && r.body.awarded === true && r.body.correctionReason === 'Team disqualified', show(r));
r = await until(() => teamStats(A1.id), (x) => x.won === 1);
check('stats: A1 won, H1 lost, goals unchanged', r.won === 1 && r.lost === 0 && r.goalsFor === 0, JSON.stringify(r));
r = await teamStats(H1.id);
check('stats: H1 lost, still 1 goal for', r.won === 0 && r.lost === 1 && r.goalsFor === 1 && r.played === 1, JSON.stringify(r));

console.log('\n# semi-final 2, then the award is taken back once the final is scheduled');
p = await play(s2.id, organizer, teams, [[H2, H2.players[0], 10], [H2, H2.players[1], 20]]);
await p.finish();
r = await until(() => matchOf(final.id), (x) => x.status === 200);
check('the final exists in match-service with A1', r.status === 200 && [r.body.homeTeamId, r.body.awayTeamId].includes(A1.id), show(r));
r = await api('PUT', `${M}/${final.id}/lineups/${A1.id}`, organizer.tok, { starters: A1.players.map((x) => x.id), bench: [] });
check('A1 sets its final lineup', r.status === 200, show(r));
r = await correct(s1.id, admin, { reason: 'Appeal upheld', awardedTo: null });
check('award taken back: H1 wins 1-0 again', r.status === 200 && r.body.match.winnerTeamId === H1.id && r.body.match.awarded === false, show(r));
r = await matchOf(final.id);
check('the final now has H1 instead of A1 (match-service, at once)', [r.body.homeTeamId, r.body.awayTeamId].includes(H1.id)
  && ![r.body.homeTeamId, r.body.awayTeamId].includes(A1.id), show(r));
r = await api('GET', `${M}/${final.id}/lineups`);
const h1Side = r.body.home.teamId === H1.id ? r.body.home : r.body.away;
check('A1\'s lineup was removed from the final', h1Side.starters.length === 0, show(r));
r = await until(() => fixture(final.id), (x) => x.body[slot1] === H1.id);
check('H1 is back in the final (competition)', r.body[slot1] === H1.id && r.body.status === 'scheduled', show(r));
r = await until(() => teamStats(H1.id), (x) => x.won === 1);
check('stats: H1 won again', r.won === 1 && r.lost === 0, JSON.stringify(r));

console.log('\n# the final: H1 2-1 H2, then semi-final 1 can no longer change');
const [h1a, h1b] = H1.players;
p = await play(final.id, organizer, teams, [[H1, h1a, 10], [H1, h1a, 20], [H2, H2.players[0], 30]], {},
  { [H1.id]: { starters: [h1a.id], bench: [h1b.id] } });
r = await api('POST', `${M}/${final.id}/substitutions`, organizer.tok, { teamId: H1.id, playerOutId: h1a.id, playerInId: h1b.id, minute: 60 });
const sub = r.body;
check('substitution in the final', r.status === 201, show(r));
r = await p.finish();
check('final finished 2-1', r.status === 200 && r.body.winnerTeamId === H1.id, show(r));
r = await until(() => api('GET', `${C}${K}`), (x) => x.body.status === 'completed');
check('tournament completed, H1 champion', r.body.status === 'completed' && r.body.winnerTeamId === H1.id, show(r));
r = await correct(s1.id, organizer, award(A1.id));
check('semi-final 1 after the final started -> 409 next_match_started', is(r, 409, 'next_match_started'), show(r));

console.log('\n# correct the final after the tournament is over');
const [goal10, goal20, goal30] = p.events;
r = await correct(final.id, organizer, { reason: 'x', removeEventIds: [sub.id] });
check('a substitution cannot be removed -> 422', is(r, 422, 'event_not_editable'), show(r));
r = await correct(final.id, organizer, { reason: 'Offside', removeEventIds: [goal20.id] });
check('a knockout left level without penalties -> 422', is(r, 422, 'knockout_needs_winner'), show(r));
const h2Home = p.m.homeTeamId === H2.id; // H2 wins the shoot-out 4-3
r = await correct(final.id, organizer, {
  reason: 'Offside', removeEventIds: [goal20.id], decidedBy: 'penalties', penaltiesHome: h2Home ? 4 : 3, penaltiesAway: h2Home ? 3 : 4,
});
check('goal removed, H2 wins on penalties', r.status === 200 && r.body.match.homeScore + r.body.match.awayScore === 2
  && r.body.match.decidedBy === 'penalties' && r.body.match.winnerTeamId === H2.id, show(r));
r = await until(() => api('GET', `${C}${K}`), (x) => x.body.winnerTeamId === H2.id);
check('competition: H2 is the new champion, the tournament stays completed', r.body.status === 'completed' && r.body.winnerTeamId === H2.id, show(r));
r = await fixture(final.id);
check('competition: the final shows the penalties and the reason', r.body.winnerTeamId === H2.id && r.body.decidedBy === 'penalties'
  && r.body.correctionReason === 'Offside', show(r));
r = await until(() => api('GET', `${S}/tournaments/${ko.id}`), (x) => x.body.winnerTeamId === H2.id);
check('stats: H2 is the new champion', r.body.winnerTeamId === H2.id, show(r));
r = await teamStats(H2.id);
check('stats: H2 won both its matches, H1 lost the final', r.won === 2 && r.lost === 0, JSON.stringify(r));
r = await until(() => goalsOf(h1a, ko.id), (x) => x.goals === 2);
check('stats: the removed goal is no longer counted for its scorer', r.goals === 2, JSON.stringify(r));

console.log('\n# change a scorer, add and remove a card');
const [h2a, h2b] = H2.players;
r = await correct(final.id, organizer, { reason: 'Wrong scorer', removeEventIds: [goal30.id], addGoals: [{ teamId: H2.id, playerId: h2b.id, minute: 30 }] });
check('scorer changed, result the same', r.status === 200 && r.body.match.homeScore + r.body.match.awayScore === 2, show(r));
r = await until(() => goalsOf(h2b, ko.id), (x) => x.goals === 2);
const before = await goalsOf(h2a, ko.id);
check('stats: the goal moved to the new scorer', r.goals === 2 && before.goals === 1, `${JSON.stringify(r)} ${JSON.stringify(before)}`);
r = await correct(final.id, organizer, { reason: 'x', addCards: [{ teamId: H1.id, playerId: h1a.id, card: 'yellow', minute: 70 }] });
check('a card for a player who was substituted off -> 422', is(r, 422, 'player_not_on_pitch'), show(r));
r = await correct(final.id, organizer, { reason: 'Missed card', addCards: [{ teamId: H1.id, playerId: h1b.id, card: 'yellow', minute: 70 }] });
const card = r.body.events?.find((e) => e.type === 'card');
check('a yellow card added after the match', r.status === 200 && card?.playerId === h1b.id, show(r));
r = await until(() => goalsOf(h1b, ko.id), (x) => x.yellowCards === 1);
check('stats: the card is counted', r.yellowCards === 1, JSON.stringify(r));
r = await correct(final.id, admin, { reason: 'Card was for another player', removeEventIds: [card.id] });
check('the card is removed', r.status === 200 && !r.body.events.some((e) => e.id === card.id), show(r));
r = await until(() => goalsOf(h1b, ko.id), (x) => x.yellowCards === 0);
check('stats: the card is no longer counted', r.yellowCards === 0, JSON.stringify(r));

// ======================================================================
console.log('\n# a two-team league: the award changes the table and the champion');
const lg = await openTournament(admin, { name: `Corrections league ${tag}`, format: 'round_robin', minPlayersPerTeam: 1 });
const L = `/tournaments/${lg.id}`;
const lteams = {};
for (const [i, p1] of players.slice(8, 10).entries()) { const t = await team(admin, lg.id, [p1], `LG ${'XY'[i]}`); lteams[t.id] = t; }
await api('POST', `${C}${L}/close-registration`, admin.tok);
await api('POST', `${C}${L}/start`, admin.tok);
const [lf] = (await api('GET', `${C}${L}/fixtures`)).body;
const [X, Y] = [lteams[lf.homeTeamId], lteams[lf.awayTeamId]];
p = await play(lf.id, admin, lteams, [[X, X.players[0], 10]]);
await p.finish();
r = await until(() => api('GET', `${C}${L}`), (x) => x.body.status === 'completed');
check('league completed, X champion', r.body.winnerTeamId === X.id, show(r));
r = await correct(lf.id, admin, award(Y.id, 'Ineligible player'));
check('the win is awarded to Y', r.status === 200 && r.body.match.winnerTeamId === Y.id, show(r));
r = await until(() => api('GET', `${C}${L}`), (x) => x.body.winnerTeamId === Y.id);
check('competition: Y is the new champion', r.body.winnerTeamId === Y.id, show(r));
r = await api('GET', `${C}${L}/standings`);
check('table: Y first with 3 points, though it lost 0-1 on the pitch', r.body[0].teamId === Y.id && r.body[0].points === 3
  && r.body[0].goalsFor === 0 && r.body[1].points === 0, show(r));
r = await until(() => api('GET', `${S}/tournaments/${lg.id}`), (x) => x.body.winnerTeamId === Y.id);
check('stats: Y is the new champion', r.body.winnerTeamId === Y.id, show(r));

console.log('\n# a cancelled tournament keeps its results');
const lg2 = await openTournament(admin, { name: `Corrections cancelled ${tag}`, format: 'round_robin', minPlayersPerTeam: 1 });
const L2 = `/tournaments/${lg2.id}`;
const cteams = {};
for (const [i, p1] of players.slice(10, 13).entries()) { const t = await team(admin, lg2.id, [p1], `CX ${'PQR'[i]}`); cteams[t.id] = t; }
await api('POST', `${C}${L2}/close-registration`, admin.tok);
await api('POST', `${C}${L2}/start`, admin.tok);
const [cf] = (await api('GET', `${C}${L2}/fixtures?status=scheduled`)).body;
p = await play(cf.id, admin, cteams, []);
await p.finish();
await until(() => fixture(cf.id), (x) => x.body.status === 'finished');
r = await api('POST', `${C}${L2}/cancel`, admin.tok);
check('the league is cancelled after one match', r.status === 200 && r.body.status === 'cancelled', show(r));
r = await correct(cf.id, admin, award(cf.homeTeamId));
check('a match of a cancelled tournament -> 409 tournament_cancelled', is(r, 409, 'tournament_cancelled'), show(r));

finish();
