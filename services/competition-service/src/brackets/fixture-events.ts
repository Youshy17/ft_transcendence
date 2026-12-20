import type { Emit } from '../messaging/events.service.js';
import { Tournament, TournamentFormat } from '../tournaments/entities/tournament.entity.js';
import type { Fixture } from './entities/fixture.entity.js';

type ReadyFixture = Pick<Fixture, 'id' | 'round' | 'homeTeamId' | 'awayTeamId'> & { scheduledAt?: Date | null };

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
    data: {
      fixtureId: f.id,
      tournamentId: t.id,
      round: f.round,
      homeTeamId: f.homeTeamId,
      awayTeamId: f.awayTeamId,
      scheduledAt: f.scheduledAt ?? null,
      knockout: t.format === TournamentFormat.SINGLE_ELIMINATION,
      halfDurationMinutes: t.halfDurationMinutes,   // minutes in each half, for the match clock
    },
  });
}
