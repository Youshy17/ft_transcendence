import { describe, expect, it } from 'vitest';
import { FixtureStatus as S, PlannedFixture } from '../fixture.types.js';
import { knockoutRoundName, seedOrder, singleElimination } from './single-elimination.js';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

/** plays the bracket; the better seed always wins */
function play(fixtures: PlannedFixture[]) {
  const byId = new Map(fixtures.map((f) => [f.id, f]));
  const seed = (t: string) => Number(t.slice(1));
  let champion: string;
  for (const f of fixtures) {
    if (f.status === S.BYE) continue;
    expect(f.status).toBe(S.SCHEDULED); // both teams are known when its turn comes
    champion = seed(f.homeTeamId) < seed(f.awayTeamId) ? f.homeTeamId : f.awayTeamId;
    if (!f.nextFixtureId) continue;
    const next = byId.get(f.nextFixtureId);
    if (f.nextSlot === 'home') next.homeTeamId = champion;
    else next.awayTeamId = champion;
    if (next.homeTeamId && next.awayTeamId) next.status = S.SCHEDULED;
  }
  return champion;
}

describe('seedOrder', () => {
  it('builds the standard order', () => {
    expect(seedOrder(2)).toEqual([1, 2]);
    expect(seedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
});

describe.each([2, 3, 5, 8, 13, 16, 64])('singleElimination with %i teams', (n) => {
  const teams = ids(n);
  const fixtures = singleElimination(teams);
  const size = 2 ** Math.ceil(Math.log2(n));
  const first = fixtures.filter((f) => f.round === 1);
  const byes = fixtures.filter((f) => f.status === S.BYE);

  it('has size - 1 fixtures over log2(size) rounds', () => {
    expect(fixtures).toHaveLength(size - 1);
    expect(Math.max(...fixtures.map((f) => f.round))).toBe(Math.log2(size));
    expect(fixtures.length - byes.length).toBe(n - 1); // n - 1 matches are really played
  });
  it('places every team exactly once in round 1', () => {
    const placed = first.flatMap((f) => [f.homeTeamId, f.awayTeamId]).filter(Boolean);
    expect([...placed].sort()).toEqual([...teams].sort());
  });
  it('gives the byes to the top seeds, already in round 2', () => {
    expect(byes.map((f) => f.winnerTeamId).sort()).toEqual(teams.slice(0, size - n).sort());
    for (const f of byes) {
      const next = fixtures.find((x) => x.id === f.nextFixtureId);
      expect([next.homeTeamId, next.awayTeamId]).toContain(f.winnerTeamId);
    }
  });
  it('links every fixture but the final to a different free slot', () => {
    const slots = fixtures.filter((f) => f.nextFixtureId).map((f) => `${f.nextFixtureId}:${f.nextSlot}`);
    expect(slots).toHaveLength(size - 2);
    expect(new Set(slots).size).toBe(size - 2);
    expect(fixtures.filter((f) => !f.nextFixtureId)).toHaveLength(1);
  });
  it('seeds 1 and 2 only meet in the final, and seed 1 wins when favourites win', () => {
    const copy = fixtures.map((f) => ({ ...f }));
    expect(play(copy)).toBe('t1');
    const final = copy.at(-1);
    expect([final.homeTeamId, final.awayTeamId].sort()).toEqual(['t1', 't2']);
  });
});

it('refuses fewer than 2 teams', () => expect(() => singleElimination(['t1'])).toThrow());

it('names the rounds', () => {
  expect([1, 2, 3, 4, 5].map((r) => knockoutRoundName(r, 5))).toEqual([
    'Round of 32', 'Round of 16', 'Quarter-finals', 'Semi-finals', 'Final',
  ]);
});
