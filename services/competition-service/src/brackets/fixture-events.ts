import type { Emit } from '../messaging/events.service.js';
import { Tournament, TournamentFormat } from '../tournaments/entities/tournament.entity.js';
import type { Fixture } from './entities/fixture.entity.js';

type ReadyFixture = Pick<Fixture, 'id' | 'round' | 'homeTeamId' | 'awayTeamId'> & { scheduledAt?: Date | null };

/** what match-service needs to create (or fix) the match, which has the same id */
function fixturePayload(t: Tournament, f: ReadyFixture) {
  return {
    fixtureId: f.id,
    tournamentId: t.id,
    round: f.round,
    homeTeamId: f.homeTeamId,
    awayTeamId: f.awayTeamId,
    scheduledAt: f.scheduledAt ?? null,
    knockout: t.format === TournamentFormat.SINGLE_ELIMINATION,
    halfDurationMinutes: t.halfDurationMinutes,   // minutes in each half, for the match clock
  };
}

/** both teams are known: match-service creates the match, with the same id */
export function emitFixtureReady(
  emit: Emit,
  t: Tournament,
  f: ReadyFixture,
  members: Map<string, string[]>,
  actorId: string | null,
): void {
  emit('competition.fixture_ready', {
    actorId,
    notify: [...(members.get(f.homeTeamId) ?? []), ...(members.get(f.awayTeamId) ?? [])],
    data: fixturePayload(t, f),
  });
}

/** a corrected result changed one team of this match: the players of both teams concerned are told */
export function emitFixtureTeamsChanged(
  emit: Emit,
  t: Tournament,
  f: ReadyFixture,
  change: { removedTeamId: string; addedTeamId: string },
  members: Map<string, string[]>,
  actorId: string | null,
): void {
  emit('competition.fixture_teams_changed', {
    actorId,
    notify: [...(members.get(change.removedTeamId) ?? []), ...(members.get(change.addedTeamId) ?? [])],
    data: { ...fixturePayload(t, f), ...change },
  });
}
