import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SortOrder } from '../src/common/dto/sort.dto.js';
import { PlayerSort } from '../src/players/dto.js';
import { PlayerTournamentStats } from '../src/players/player-tournament-stats.entity.js';
import { TeamSort } from '../src/teams/dto.js';
import { cup, uuids, World, world } from './fixtures.js';
import { testDb } from './test-db.js';

let db: DataSource;
let w: World;
let c: Awaited<ReturnType<typeof cup>>;
let other: Awaited<ReturnType<typeof cup>>;

const stats = (userId: string, counters: Partial<PlayerTournamentStats>, tournamentId = c.tournamentId) =>
  db.manager.update(PlayerTournamentStats, { tournamentId, userId }, counters);

beforeAll(async () => {
  db = await testDb();
  w = world(db);
  c = await cup(w);
  other = await cup(w);
  await stats(c.a1, { goals: 3, assists: 1, matchesPlayed: 2 });
  await stats(c.a2, { goals: 3, assists: 1, matchesPlayed: 1 }); // same goals and assists in fewer matches
  await stats(c.b1, { goals: 2, assists: 2, matchesPlayed: 2, yellowCards: 3 });
  await stats(c.b2, { goals: 2, assists: 2, matchesPlayed: 2, redCards: 1 }); // equal to b1 on goals, assists, matches
  await stats(c.b3, { goals: 1, matchesPlayed: 1, yellowCards: 1 });
  // a1 also played the other tournament
  await w.send('competition.team_updated', { teamId: other.A, name: 'Others' });
  await db.manager.insert(PlayerTournamentStats, { tournamentId: other.tournamentId, userId: c.a1, teamId: other.A, goals: 1, matchesPlayed: 4 });
}, 60_000);
afterAll(() => db?.destroy());

const board = (q: object = {}) => w.players.board({ page: 1, limit: 50, sort: PlayerSort.GOALS, order: SortOrder.DESC, ...q });

describe('top lists', () => {
  it('scorers: goals, then assists, then fewer matches; equal players share a rank; nobody with 0', async () => {
    const rows = await w.tournaments.topScorers(c.tournamentId, 10);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 3, 5]);
    expect(rows.slice(0, 2).map((r) => r.userId)).toEqual([c.a2, c.a1]);
    expect(rows[4].userId).toBe(c.b3);
    expect(rows[0]).toEqual({
      rank: 1, userId: c.a2, tournamentId: c.tournamentId, teamId: c.A, teamName: 'Alpha',
      matchesPlayed: 1, starts: 0, goals: 3, ownGoals: 0, assists: 1, yellowCards: 0, redCards: 0,
    });
    expect(await w.tournaments.topScorers(c.tournamentId, 2)).toHaveLength(2);
  });

  it('assists, then goals', async () => {
    const rows = await w.tournaments.topAssists(c.tournamentId, 10);
    expect(rows.map((r) => [r.rank, r.assists, r.goals])).toEqual([[1, 2, 2], [1, 2, 2], [3, 1, 3], [3, 1, 3]]);
  });

  it('discipline: red cards before yellow cards', async () => {
    expect((await w.tournaments.discipline(c.tournamentId, 10)).map((r) => r.userId)).toEqual([c.b2, c.b1, c.b3]);
  });

  it('404 for an unknown tournament', async () => {
    const [id] = uuids(1);
    for (const call of [() => w.tournaments.topScorers(id, 1), () => w.tournaments.teamBoard(id, { sort: TeamSort.WON, order: SortOrder.DESC })]) {
      await expect(call()).rejects.toMatchObject({ status: 404, response: { error: 'tournament_not_found' } });
    }
  });
});

describe('player board', () => {
  it('career totals add up the tournaments and name no team', async () => {
    const { items, total } = await board();
    expect(total).toBe(12);
    expect(items[0]).toMatchObject({ rank: 1, userId: c.a1, goals: 4, matchesPlayed: 6, tournamentId: null, teamId: null, teamName: null });
  });

  it('filters by tournament and by team, and keeps players with 0', async () => {
    expect((await board({ tournamentId: c.tournamentId })).total).toBe(6);
    const team = await board({ teamId: c.B });
    expect(team.items.map((r) => r.teamName)).toEqual(['Beta', 'Beta', 'Beta']);
    expect(await board({ tournamentId: c.tournamentId, teamId: other.A })).toMatchObject({ items: [], total: 0 });
  });

  it('asc is the same board from the bottom', async () => {
    const { items } = await board({ tournamentId: c.tournamentId, order: SortOrder.ASC });
    expect(items.map((r) => r.goals)).toEqual([0, 1, 2, 2, 3, 3]);
    expect(items[items.length - 1].userId).toBe(c.a2);
  });

  it('pages do not overlap, and ranks go on from the page before', async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => board({ tournamentId: c.tournamentId, page, limit: 2 })));
    expect(new Set(pages.flatMap((p) => p.items.map((r) => r.userId))).size).toBe(6);
    expect(pages[1].items.map((r) => r.rank)).toEqual([3, 3]);
    expect(await board({ page: 99 })).toMatchObject({ items: [], total: 12, page: 99, limit: 50 });
  });

  it.each(Object.values(PlayerSort))('sort=%s', async (sort) => {
    const values = (await board({ sort })).items.map((r) => r[sort]);
    expect(values).toEqual([...values].sort((x, y) => y - x));
  });
});

describe('one player', () => {
  it('totals cover what is listed', async () => {
    const all = await w.players.findOne(c.a1);
    expect(all.totals).toMatchObject({ goals: 4, matchesPlayed: 6 });
    expect(all.byTournament.map((t) => t.teamName).sort()).toEqual(['Alpha', 'Others']);
    const one = await w.players.findOne(c.a1, c.tournamentId);
    expect(one.totals).toMatchObject({ goals: 3, matchesPlayed: 2 });
    expect(one.byTournament).toHaveLength(1);
  });

  it('a player without rows gets zeros', async () => {
    const [userId] = uuids(1);
    const { totals, byTournament } = await w.players.findOne(userId);
    expect(Object.values(totals)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(byTournament).toEqual([]);
  });
});

describe('team board', () => {
  it.each(Object.values(TeamSort))('sort=%s, both ways', async (sort) => {
    const m = other.match();
    await m.start();
    await m.finish(3, 1, other.A);
    for (const order of [SortOrder.DESC, SortOrder.ASC]) {
      const values = (await w.tournaments.teamBoard(other.tournamentId, { sort, order })).map((t) => t[sort]);
      expect(values).toHaveLength(2);
      expect(values).toEqual([...values].sort((x, y) => (order === SortOrder.DESC ? y - x : x - y)));
    }
  });
});
