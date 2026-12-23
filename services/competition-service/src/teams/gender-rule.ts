import { unprocessable } from '../common/errors.js';
import type { PlayerGender } from '../integrations/users-client.service.js';
import { Tournament, TournamentGender } from '../tournaments/entities/tournament.entity.js';

const RULES = {
  [TournamentGender.MEN]: { gender: 'male', name: "a men's tournament" },
  [TournamentGender.WOMEN]: { gender: 'female', name: "a women's tournament" },
} as const;

/**
 * May a player with this gender be on a team of this tournament? Men's: male only, women's: female only,
 * mixed: anyone, a player with no gender yet (null, a profile from before it existed) included.
 */
export function genderProblem(tournament: TournamentGender, player: PlayerGender | null) {
  if (tournament === TournamentGender.MIXED) return null;
  if (player === null) return 'gender_required';
  return player === RULES[tournament].gender ? null : 'gender_not_allowed';
}

/** 422 when the player may not join; self: the caller is that player (else the leader invites them) */
export function assertGenderFits(t: Pick<Tournament, 'gender'>, userId: string, gender: PlayerGender | null, self: boolean): void {
  if (t.gender === TournamentGender.MIXED) return;
  const problem = genderProblem(t.gender, gender);
  if (!problem) return;
  const rule = `This is ${RULES[t.gender].name}: only ${RULES[t.gender].gender} players can join.`;
  const details = { userId, tournamentGender: t.gender };
  if (problem === 'gender_not_allowed') throw unprocessable(problem, rule, details);
  throw unprocessable(problem, self
    ? `${rule} Set your gender in your player profile first (PATCH /api/users/players/me).`
    : `${rule} This player has not set their gender yet.`, details);
}
