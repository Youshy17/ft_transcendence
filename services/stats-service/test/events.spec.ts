import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BadMessageError } from '../src/messaging/rabbit.service.js';
import { cup, envelope, uuids, World, world } from './fixtures.js';
import { testDb } from './test-db.js';

let db: DataSource;
let w: World;
let c: Awaited<ReturnType<typeof cup>>;
let m: ReturnType<typeof c.match>;

beforeAll(async () => { db = await testDb(); w = world(db); }, 60_000);
afterAll(() => db?.destroy());
beforeEach(async () => { c = await cup(w); m = c.match(); });

const player = async (id: string) => (await w.players.findOne(id)).totals;
const summary = () => w.tournaments.summary(c.tournamentId);

describe('competition events', () => {
  it('a registered team shows zeros for the team and its players', async () => {
    expect(await w.teams.findOne(c.A)).toMatchObject({ teamName: 'Alpha', tournamentId: c.tournamentId, played: 0, goalDiff: 0 });
    expect((await w.players.findOne(c.a1)).byTournament).toEqual([
      { tournamentId: c.tournamentId, teamId: c.A, teamName: 'Alpha', matchesPlayed: 0, starts: 0, goals: 0, ownGoals: 0, assists: 0, yellowCards: 0, redCards: 0 },
    ]);
    expect(await summary()).toEqual({
      tournamentId: c.tournamentId, name: 'Cup', status: 'registration_open', teams: 2,
      matchesPlayed: 0, goals: 0, goalsPerMatch: 0, winnerTeamId: null, topScorer: null,
    });
  });

  it('follows renames and the status of the tournament', async () => {
    const { tournamentId } = c;
    await w.send('competition.tournament_updated', { tournamentId, name: 'Winter Cup', fields: ['name'] });
    await w.send('competition.team_updated', { tournamentId, teamId: c.A, name: 'Alpha FC', leaderId: c.a1 });
    await w.send('competition.tournament_started', { tournamentId });
    expect(await summary()).toMatchObject({ name: 'Winter Cup', status: 'in_progress' });
    expect((await w.teams.findOne(c.A)).teamName).toBe('Alpha FC');
    await w.send('competition.tournament_completed', { tournamentId, winnerTeamId: c.A });
    expect(await summary()).toMatchObject({ status: 'completed', winnerTeamId: c.A });
  });

  it('ignores drafts and teams that are not registered', async () => {
    const [tournamentId, teamId] = uuids(2);
    await w.send('competition.tournament_updated', { tournamentId, name: 'Draft', fields: ['name'] });
    await w.send('competition.tournament_cancelled', { tournamentId });
    await w.send('competition.team_updated', { teamId, tournamentId, name: 'Forming' });
    await w.send('competition.team_withdrawn', { teamId, tournamentId });
    // nothing was kept: no name, zeros, like a tournament and a team stats-service never heard of
    expect(await w.tournaments.summary(tournamentId)).toMatchObject({ name: null, status: null, teams: 0, matchesPlayed: 0 });
    expect(await w.teams.findOne(teamId)).toMatchObject({ tournamentId: null, teamName: null, played: 0 });
  });

  it('a withdrawn team leaves the boards, and its player can come back in another team', async () => {
    const { tournamentId, A, B, a1, a2, b1 } = c;
    await w.send('competition.team_withdrawn', { tournamentId, teamId: A });
    expect((await summary()).teams).toBe(1);
    expect((await w.players.findOne(a1)).byTournament).toEqual([]);
    expect((await w.players.findOne(b1)).byTournament).toHaveLength(1);

    await w.send('competition.team_withdrawn', { tournamentId, teamId: B });
    await w.send('competition.team_registered', { tournamentId, teamId: B, name: 'Beta', players: [b1, a1] });
    expect((await w.players.findOne(a1)).byTournament).toMatchObject([{ teamId: B, teamName: 'Beta' }]);

    // Alpha registers again, without a1
    await w.send('competition.team_registered', { tournamentId, teamId: A, name: 'Alpha', players: [a2] });
    expect((await summary()).teams).toBe(2);
    expect((await w.players.findOne(a1)).byTournament).toMatchObject([{ teamId: B }]);
  });

  it('a team that already played keeps its rows', async () => {
    await m.start();
    await m.finish(1, 0, c.A);
    await w.send('competition.team_withdrawn', { tournamentId: c.tournamentId, teamId: c.A });
    expect(await w.teams.findOne(c.A)).toMatchObject({ played: 1, won: 1 });
    expect(await player(c.a1)).toMatchObject({ matchesPlayed: 1 });
    expect((await w.players.findOne(c.a3)).byTournament).toEqual([]); // never played
  });
});

describe('match events', () => {
  beforeEach(() => m.start());

  it('counts appearances only when the match finishes', async () => {
    await m.sub(c.A, c.a1, c.a3);
    expect(await player(c.a1)).toMatchObject({ matchesPlayed: 0, starts: 0 });
    await m.finish(0, 0);
    expect(await player(c.a1)).toMatchObject({ matchesPlayed: 1, starts: 1 }); // started, then went off
    expect(await player(c.a3)).toMatchObject({ matchesPlayed: 1, starts: 0 }); // came on
    expect(await player(c.b3)).toMatchObject({ matchesPlayed: 0, starts: 0 }); // stayed on the bench
  });

  it('a goal, then its undo, gives 0', async () => {
    const goal = await m.goal(c.A, c.a1, { assistPlayerId: c.a2 });
    expect(await player(c.a1)).toMatchObject({ goals: 1, assists: 0 });
    expect(await player(c.a2)).toMatchObject({ goals: 0, assists: 1 });
    await m.undo(goal, 'goal');
    await m.undo(goal, 'goal'); // a second undo must not go below 0
    expect(await player(c.a1)).toMatchObject({ goals: 0 });
    expect(await player(c.a2)).toMatchObject({ assists: 0 });
  });

  it('an undo takes away only the event it names', async () => {
    await m.goal(c.A, c.a1);
    const second = await m.goal(c.A, c.a1);
    await m.undo(second, 'goal');
    expect(await player(c.a1)).toMatchObject({ goals: 1 });
  });

  it('an own goal never counts as a goal, and the player keeps their own team', async () => {
    const own = await m.goal(c.A, c.b1, { ownGoal: true }); // for Alpha, by a Beta player
    expect(await player(c.b1)).toMatchObject({ goals: 0, ownGoals: 1 });
    expect((await w.players.findOne(c.b1)).byTournament).toMatchObject([{ teamId: c.B }]);
    expect((await summary()).topScorer).toBeNull();
    await m.undo(own, 'goal');
    expect(await player(c.b1)).toMatchObject({ ownGoals: 0 });
  });

  it('counts cards for the player and the team, and undoes them', async () => {
    await m.card(c.B, c.b1, 'yellow');
    const red = await m.card(c.B, c.b1, 'red');
    expect(await player(c.b1)).toMatchObject({ yellowCards: 1, redCards: 1 });
    expect(await w.teams.findOne(c.B)).toMatchObject({ yellowCards: 1, redCards: 1 });
    await m.undo(red, 'card');
    expect(await player(c.b1)).toMatchObject({ yellowCards: 1, redCards: 0 });
    expect(await w.teams.findOne(c.B)).toMatchObject({ yellowCards: 1, redCards: 0 });
  });

  it('an undone substitution is not an appearance', async () => {
    const sub = await m.sub(c.A, c.a1, c.a3);
    await m.undo(sub, 'substitution');
    await m.finish(0, 0);
    expect(await player(c.a3)).toMatchObject({ matchesPlayed: 0 });
    expect(await player(c.a1)).toMatchObject({ matchesPlayed: 1 });
  });

  it('a finished match updates both teams and the tournament', async () => {
    await m.finish(2, 1, c.A);
    expect(await w.teams.findOne(c.A)).toMatchObject({ played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 2, goalsAgainst: 1, goalDiff: 1, cleanSheets: 0 });
    expect(await w.teams.findOne(c.B)).toMatchObject({ played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 1, goalsAgainst: 2, goalDiff: -1 });
    const second = c.match();
    await second.start();
    await second.finish(0, 0, c.B); // shoot-out
    expect(await w.teams.findOne(c.B)).toMatchObject({ played: 2, won: 1, drawn: 0, lost: 1, goalsFor: 1, cleanSheets: 1 });
    expect(await summary()).toMatchObject({ matchesPlayed: 2, goals: 3, goalsPerMatch: 1.5 });
  });

  it('a cancelled match adds nothing', async () => {
    const before = await Promise.all([c.a1, c.a2, c.a3, c.b1].map(player));
    await m.goal(c.A, c.a1, { assistPlayerId: c.a2 });
    await m.goal(c.A, c.b1, { ownGoal: true });
    await m.undo(await m.goal(c.A, c.a1), 'goal'); // already undone: not taken away twice
    await m.card(c.B, c.b1, 'yellow');
    await m.sub(c.A, c.a1, c.a3);
    await m.cancel();
    expect(await Promise.all([c.a1, c.a2, c.a3, c.b1].map(player))).toEqual(before);
    expect(await w.teams.findOne(c.B)).toMatchObject({ played: 0, yellowCards: 0 });
    expect(await summary()).toMatchObject({ matchesPlayed: 0, goals: 0, topScorer: null });
  });

  it('a match is counted once, and cannot be cancelled afterwards', async () => {
    await m.goal(c.A, c.a1);
    await m.finish(1, 0, c.A);
    await m.finish(1, 0, c.A); // another message (new eventId) about the same match
    await m.cancel();
    expect(await w.teams.findOne(c.A)).toMatchObject({ played: 1, won: 1 });
    expect(await player(c.a1)).toMatchObject({ matchesPlayed: 1, goals: 1 });
  });
});

describe('corrected results', () => {
  beforeEach(() => m.start());
  const previous = (homeScore: number, awayScore: number, winnerTeamId: string | null) => ({ homeScore, awayScore, winnerTeamId });

  it('moves the win and the goals to the new result; matches played stay the same', async () => {
    await m.finish(2, 1, c.A);
    await m.correct(1, 3, c.B, previous(2, 1, c.A));
    expect(await w.teams.findOne(c.A)).toMatchObject({ played: 1, won: 0, lost: 1, goalsFor: 1, goalsAgainst: 3 });
    expect(await w.teams.findOne(c.B)).toMatchObject({ played: 1, won: 1, lost: 0, goalsFor: 3, goalsAgainst: 1 });
    expect(await summary()).toMatchObject({ matchesPlayed: 1, goals: 4 });
    expect(await player(c.a1)).toMatchObject({ matchesPlayed: 1 });
  });

  it('an awarded win counts whatever the score, and a second correction starts from the first', async () => {
    await m.finish(2, 0, c.A);
    await m.correct(2, 0, c.B, previous(2, 0, c.A)); // awarded to Beta
    expect(await w.teams.findOne(c.B)).toMatchObject({ won: 1, lost: 0, goalsFor: 0, cleanSheets: 0 });
    await m.correct(0, 0, null, previous(9, 9, null)); // a league draw; the stored result counts, not this
    expect(await w.teams.findOne(c.A)).toMatchObject({ played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 0, cleanSheets: 1 });
    expect(await w.teams.findOne(c.B)).toMatchObject({ played: 1, won: 0, drawn: 1, lost: 0, cleanSheets: 1 });
    expect(await summary()).toMatchObject({ goals: 0 });
  });

  it('a match counted before match_results existed is corrected from the previous result in the message', async () => {
    await m.finish(1, 0, c.A);
    await db.query('DELETE FROM match_results');
    await m.correct(1, 2, c.B, previous(1, 0, c.A));
    expect(await w.teams.findOne(c.A)).toMatchObject({ won: 0, lost: 1, goalsFor: 1, goalsAgainst: 2 });
    expect(await summary()).toMatchObject({ goals: 3 });
  });

  it('a match that was never counted is not changed', async () => {
    await m.correct(3, 0, c.A, previous(1, 0, c.A));
    expect(await w.teams.findOne(c.A)).toMatchObject({ played: 0, won: 0, goalsFor: 0 });
  });

  it('a new champion replaces the old one', async () => {
    await w.send('competition.tournament_completed', { tournamentId: c.tournamentId, winnerTeamId: c.A });
    await w.send('competition.tournament_winner_changed', { tournamentId: c.tournamentId, winnerTeamId: c.B, previousWinnerTeamId: c.A });
    expect(await summary()).toMatchObject({ status: 'completed', winnerTeamId: c.B });
  });
});

describe('delivery', () => {
  it('the same message twice counts once', async () => {
    await m.start();
    const [matchEventId] = uuids(1);
    const goal = { matchId: m.matchId, tournamentId: c.tournamentId, matchEventId, teamId: c.A, playerId: c.a1, ownGoal: false };
    const message = envelope(goal);
    await w.deliver('match.goal_scored', message);
    await w.deliver('match.goal_scored', message);
    await w.send('match.goal_scored', goal); // the same goal in a new message
    expect(await player(c.a1)).toMatchObject({ goals: 1 });
  });

  it('matches of a tournament opened before stats-service ran still count, without names', async () => {
    const [tournamentId, home, away, matchId, p1, p2, matchEventId] = uuids(7);
    const base = { matchId, tournamentId };
    await w.send('match.started', { ...base, homeTeamId: home, awayTeamId: away, lineups: { home: { starters: [p1] }, away: { starters: [p2] } } });
    await w.send('match.goal_scored', { ...base, matchEventId, teamId: home, playerId: p1, ownGoal: false });
    await w.send('match.finished', { ...base, homeTeamId: home, awayTeamId: away, homeScore: 1, awayScore: 0, winnerTeamId: home });
    expect(await w.tournaments.summary(tournamentId)).toMatchObject({
      name: null, status: 'in_progress', teams: 2, matchesPlayed: 1, goals: 1, topScorer: { userId: p1, goals: 1 },
    });
    expect(await w.teams.findOne(home)).toMatchObject({ teamName: null, won: 1 });
    await w.send('competition.tournament_updated', { tournamentId, name: 'Old Cup', fields: ['description'] });
    expect((await w.tournaments.summary(tournamentId)).name).toBe('Old Cup');
  });

  it('a goal still counts when match.started was lost', async () => {
    await m.goal(c.A, c.a1);
    const [stranger] = uuids(1);
    await m.goal(c.A, stranger, { ownGoal: true });
    expect(await player(c.a1)).toMatchObject({ goals: 1 });
    expect((await w.players.findOne(stranger)).byTournament).toMatchObject([{ teamId: null, teamName: null, ownGoals: 1 }]);
  });

  it.each([
    ['not an object', 'match.cancelled', () => 'hello'],
    ['no eventId', 'match.cancelled', () => ({ ...envelope({ matchId: m.matchId, tournamentId: c.tournamentId }), eventId: undefined })],
    ['numeric ids', 'match.goal_scored', () => envelope({ matchId: 1, tournamentId: 2, matchEventId: 3, teamId: 4, playerId: 5 })],
    ['unknown card', 'match.card_given', () => envelope({ matchId: m.matchId, tournamentId: c.tournamentId, matchEventId: m.matchId, teamId: c.A, playerId: c.a1, card: 'blue' })],
    ['no lineups', 'match.started', () => envelope({ matchId: m.matchId, tournamentId: c.tournamentId, homeTeamId: c.A, awayTeamId: c.B })],
    ['half a lineup', 'match.started', () => envelope({ matchId: m.matchId, tournamentId: c.tournamentId, homeTeamId: c.A, awayTeamId: c.B, lineups: { home: { starters: [c.a1] } } })],
    ['a winner who did not play', 'match.finished', () => envelope({ matchId: m.matchId, tournamentId: c.tournamentId, homeTeamId: c.A, awayTeamId: c.B, homeScore: 1, awayScore: 1, winnerTeamId: c.a1 })],
  ])('refuses a bad message: %s', async (_name, key, message) => {
    await expect(w.deliver(key, message())).rejects.toBeInstanceOf(BadMessageError);
  });

  it('a message that failed can be sent again: its id is rolled back too', async () => {
    const message = envelope({ matchId: m.matchId, tournamentId: c.tournamentId, homeTeamId: c.A, awayTeamId: c.B, homeScore: 1, awayScore: 1, winnerTeamId: c.a1 });
    await expect(w.deliver('match.finished', message)).rejects.toThrow();
    await w.deliver('match.finished', { ...message, winnerTeamId: c.B });
    expect(await w.teams.findOne(c.B)).toMatchObject({ played: 1, won: 1 });
  });
});
