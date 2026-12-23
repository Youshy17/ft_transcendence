import { expect, it } from 'vitest';
import { TournamentGender } from '../tournaments/entities/tournament.entity.js';
import { assertGenderFits, genderProblem } from './gender-rule.js';

const { MEN, WOMEN, MIXED } = TournamentGender;
const refusal = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as any).getResponse(); }
  return null;
};

it("a men's tournament takes male players only", () => {
  expect(genderProblem(MEN, 'male')).toBeNull();
  expect(genderProblem(MEN, 'female')).toBe('gender_not_allowed');
});
it("a women's tournament takes female players only", () => {
  expect(genderProblem(WOMEN, 'female')).toBeNull();
  expect(genderProblem(WOMEN, 'male')).toBe('gender_not_allowed');
});
it('a mixed tournament takes everyone, a player with no gender yet included', () => {
  for (const gender of ['male', 'female', null] as const) expect(genderProblem(MIXED, gender)).toBeNull();
});
it("a player with no gender yet can't join a men's or women's tournament", () => {
  expect(genderProblem(MEN, null)).toBe('gender_required');
  expect(genderProblem(WOMEN, null)).toBe('gender_required');
});
it('refuses with 422 and says why', () => {
  expect(refusal(() => assertGenderFits({ gender: WOMEN }, 'u1', 'male', true))).toEqual({
    statusCode: 422,
    error: 'gender_not_allowed',
    message: "This is a women's tournament: only female players can join.",
    details: { userId: 'u1', tournamentGender: 'women' },
  });
  expect(refusal(() => assertGenderFits({ gender: MEN }, 'u1', 'female', false))?.message).toBe(
    "This is a men's tournament: only male players can join.",
  );
  expect(refusal(() => assertGenderFits({ gender: MEN }, 'u1', 'male', false))).toBeNull();
  expect(refusal(() => assertGenderFits({ gender: MIXED }, 'u1', null, true))).toBeNull();
});
it('a player with no gender yet is told where to set it; a leader is told the player has none', () => {
  const self = refusal(() => assertGenderFits({ gender: WOMEN }, 'u1', null, true));
  expect(self).toMatchObject({ statusCode: 422, error: 'gender_required' });
  expect(self.message).toContain('PATCH /api/users/players/me');
  expect(refusal(() => assertGenderFits({ gender: MEN }, 'u2', null, false))).toMatchObject({
    error: 'gender_required',
    message: "This is a men's tournament: only male players can join. This player has not set their gender yet.",
    details: { userId: 'u2', tournamentGender: 'men' },
  });
});
