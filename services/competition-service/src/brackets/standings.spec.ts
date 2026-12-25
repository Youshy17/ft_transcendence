import { expect, it } from 'vitest';
import { standings } from './standings.js';

const P = { win: 3, draw: 1, loss: 0 };
const teams = (...names: string[]) => names.map((n) => ({ id: n.toLowerCase(), name: n }));
const m = (homeTeamId: string, homeScore: number, awayScore: number, awayTeamId: string) => ({ homeTeamId, awayTeamId, homeScore, awayScore });
const order = (rows: { teamId: string }[]) => rows.map((r) => r.teamId).join('');

it('counts a win, a draw and a loss', () => {
  const [a, b, c] = standings(teams('A', 'B', 'C'), [m('a', 2, 0, 'b'), m('a', 1, 1, 'c')], P);
  expect(a).toEqual({ rank: 1, teamId: 'a', teamName: 'A', played: 2, won: 1, drawn: 1, lost: 0, goalsFor: 3, goalsAgainst: 1, goalDiff: 2, points: 4 });
  expect([b.teamId, c.teamId]).toEqual(['c', 'b']);
});
it('uses the tournament points', () => {
  const rows = standings(teams('A', 'B'), [m('a', 1, 0, 'b')], { win: 2, draw: 1, loss: 0 });
  expect(rows[0].points).toBe(2);
});
it('before any match: by name, everyone at 0', () => {
  const rows = standings(teams('B', 'A'), [], P);
  expect(order(rows)).toBe('ab');
  expect(rows.map((r) => r.rank)).toEqual([1, 2]);
});
it('tie on points: goal difference, then goals for', () => {
  expect(order(standings(teams('A', 'B', 'X', 'Y'), [m('a', 1, 0, 'x'), m('b', 3, 0, 'y')], P).slice(0, 2))).toBe('ba');
  expect(order(standings(teams('A', 'B', 'X', 'Y'), [m('a', 1, 0, 'x'), m('b', 3, 2, 'y')], P).slice(0, 2))).toBe('ba');
});
it('tie on everything: the match between the two teams', () => {
  // A and B: 1 win 1-0, 1 loss 0-1 each, and B beat A
  const rows = standings(teams('A', 'B', 'C'), [m('b', 1, 0, 'a'), m('a', 1, 0, 'c'), m('c', 1, 0, 'b')], P);
  expect(rows.map((r) => r.points)).toEqual([3, 3, 3]);
  expect(order(rows)).toBe('abc'); // a circle: head-to-head is equal too, so the name decides
  const rows2 = standings(teams('A', 'B', 'C', 'D'), [m('b', 1, 0, 'a'), m('a', 1, 0, 'c'), m('d', 1, 0, 'b')], P);
  const ab = rows2.filter((r) => 'ab'.includes(r.teamId) );
  expect(ab.map((r) => [r.points, r.goalDiff, r.goalsFor])).toEqual([[3, 0, 1], [3, 0, 1]]);
  expect(order(ab)).toBe('ba');
});
it('ignores teams that are not in the list', () => {
  expect(standings(teams('A'), [m('a', 1, 0, 'ghost')], P)).toHaveLength(1);
});

it('the winner decides when it is set: a win awarded after the match counts whatever the score', () => {
  const awarded = { ...m('a', 2, 1, 'b'), winnerTeamId: 'b' };
  const [first, second] = standings(teams('A', 'B'), [awarded], P);
  expect(first).toMatchObject({ teamId: 'b', won: 1, points: 3, goalsFor: 1, goalsAgainst: 2 });
  expect(second).toMatchObject({ teamId: 'a', lost: 1, points: 0, goalsFor: 2, goalsAgainst: 1 });
});
it('without a winner, the score still decides', () => {
  const [first] = standings(teams('A', 'B'), [{ ...m('a', 0, 2, 'b'), winnerTeamId: null }], P);
  expect(first).toMatchObject({ teamId: 'b', won: 1 });
});
