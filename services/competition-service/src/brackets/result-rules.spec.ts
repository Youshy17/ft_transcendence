import { expect, it } from 'vitest';
import { DecidedBy } from './fixture.types.js';
import { decideWinner } from './result-rules.js';

const f = { homeTeamId: 'h', awayTeamId: 'a' };
const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as any).getResponse().error; }
  return 'no error';
};

it('the higher score wins', () => {
  expect(decideWinner(f, { homeScore: 2, awayScore: 1 }, true)).toEqual({ winnerTeamId: 'h', decidedBy: 'regular' });
  expect(decideWinner(f, { homeScore: 0, awayScore: 1, decidedBy: DecidedBy.EXTRA_TIME }, true)).toEqual({ winnerTeamId: 'a', decidedBy: 'extra_time' });
});
it('a league match can be a draw', () => {
  expect(decideWinner(f, { homeScore: 1, awayScore: 1 }, false)).toEqual({ winnerTeamId: null, decidedBy: 'regular' });
});
it('a level knockout needs a winner, on penalties', () => {
  expect(decideWinner(f, { homeScore: 1, awayScore: 1, winnerTeamId: 'a' }, true)).toEqual({ winnerTeamId: 'a', decidedBy: 'penalties' });
  expect(code(() => decideWinner(f, { homeScore: 1, awayScore: 1 }, true))).toBe('knockout_needs_winner');
  expect(code(() => decideWinner(f, { homeScore: 1, awayScore: 1, winnerTeamId: 'x' }, true))).toBe('knockout_needs_winner');
});
it('refuses a winner that contradicts the score', () => {
  expect(code(() => decideWinner(f, { homeScore: 3, awayScore: 1, winnerTeamId: 'a' }, true))).toBe('invalid_winner');
  expect(code(() => decideWinner(f, { homeScore: 1, awayScore: 1, winnerTeamId: 'a' }, false))).toBe('invalid_winner');
});
