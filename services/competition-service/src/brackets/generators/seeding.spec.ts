import { expect, it } from 'vitest';
import { orderTeams, shuffle } from './seeding.js';

const team = (id: string, seed: number | null = null) => ({ id, seed });

it('shuffle keeps every item and does not change the input', () => {
  const input = Array.from({ length: 50 }, (_, i) => i);
  const out = shuffle(input);
  expect([...out].sort((a, b) => a - b)).toEqual(input);
  expect(input[0]).toBe(0);
});
it('manual: by seed, then the unseeded teams', () => {
  const out = orderTeams([team('x'), team('c', 7), team('a', 1), team('y'), team('b', 2)], true);
  expect(out.slice(0, 3)).toEqual(['a', 'b', 'c']);
  expect(out.slice(3).sort()).toEqual(['x', 'y']);
});
it('random: ignores the seeds', () => {
  const teams = Array.from({ length: 30 }, (_, i) => team(`t${i}`, i + 1));
  expect(orderTeams(teams, false)).not.toEqual(teams.map((t) => t.id)); // 1 chance in 30!
});
