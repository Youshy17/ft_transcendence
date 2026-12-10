import { describe, expect, it } from 'vitest';
import { roundRobin } from './round-robin.js';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe.each([2, 3, 5, 8, 13, 16])('roundRobin with %i teams', (n) => {
  const teams = ids(n);
  const fixtures = roundRobin(teams);

  it('every pair meets exactly once', () => {
    const pairs = fixtures.map((f) => [f.homeTeamId, f.awayTeamId].sort().join('-'));
    expect(pairs).toHaveLength((n * (n - 1)) / 2);
    expect(new Set(pairs).size).toBe(pairs.length);
  });
  it('a team plays at most once per round', () => {
    const rounds = Math.max(...fixtures.map((f) => f.round));
    expect(rounds).toBe(n % 2 ? n : n - 1);
    for (let r = 1; r <= rounds; r++) {
      const playing = fixtures.filter((f) => f.round === r).flatMap((f) => [f.homeTeamId, f.awayTeamId]);
      expect(new Set(playing).size).toBe(playing.length);
      expect(playing).toHaveLength(n % 2 ? n - 1 : n);
    }
  });
  it('home and away matches are equal (odd number of teams) or differ by 1', () => {
    for (const t of teams) {
      const home = fixtures.filter((f) => f.homeTeamId === t).length;
      const away = fixtures.filter((f) => f.awayTeamId === t).length;
      expect(Math.abs(home - away)).toBe(n % 2 ? 0 : 1);
    }
  });
  it('two legs: every pair meets home and away, in new rounds', () => {
    const two = roundRobin(teams, 2);
    const ordered = two.map((f) => `${f.homeTeamId}-${f.awayTeamId}`);
    expect(ordered).toHaveLength(n * (n - 1));
    expect(new Set(ordered).size).toBe(ordered.length);
    const keys = two.map((f) => `${f.round}:${f.position}:${f.leg}`);
    expect(new Set(keys).size).toBe(keys.length);
    const lastOfFirst = Math.max(...two.filter((f) => f.leg === 1).map((f) => f.round));
    expect(Math.min(...two.filter((f) => f.leg === 2).map((f) => f.round))).toBe(lastOfFirst + 1);
  });
});

it('refuses fewer than 2 teams', () => expect(() => roundRobin(['t1'])).toThrow());
