import { conflict } from '../common/errors.js';
import { Tournament, TournamentStatus as S } from './entities/tournament.entity.js';

/** every allowed status move, in one place */
const TRANSITIONS: Record<S, S[]> = {
  [S.DRAFT]: [S.REGISTRATION_OPEN, S.CANCELLED],
  [S.REGISTRATION_OPEN]: [S.REGISTRATION_CLOSED, S.CANCELLED],
  [S.REGISTRATION_CLOSED]: [S.REGISTRATION_OPEN, S.IN_PROGRESS, S.CANCELLED],
  [S.IN_PROGRESS]: [S.COMPLETED, S.CANCELLED],
  [S.COMPLETED]: [],
  [S.CANCELLED]: [],
};

export function assertTransition(t: Tournament, to: S): void {
  if (!TRANSITIONS[t.status].includes(to)) {
    throw conflict('invalid_transition', `A tournament cannot go from ${t.status} to ${to}.`, {
      from: t.status,
      to,
      allowed: TRANSITIONS[t.status],
    });
  }
}

/** the tournament has not started yet (teams can still withdraw or disband) */
export const notStarted = (t: Tournament) =>
  t.status === S.DRAFT || t.status === S.REGISTRATION_OPEN || t.status === S.REGISTRATION_CLOSED;

/** players can create teams, invite, join and submit */
export const registrationIsOpen = (t: Tournament, now = new Date()) =>
  t.status === S.REGISTRATION_OPEN && now <= t.registrationDeadline;

export function assertRegistrationOpen(t: Tournament): void {
  if (!registrationIsOpen(t)) {
    throw conflict('registration_closed', 'Registration for this tournament is closed.', {
      tournamentId: t.id,
      status: t.status,
      registrationDeadline: t.registrationDeadline,
    });
  }
}
