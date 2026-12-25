import { EntityManager } from 'typeorm';
import { PlayerTournamentStats } from '../../players/player-tournament-stats.entity.js';
import { TeamTournamentStats } from '../../teams/team-tournament-stats.entity.js';
import { Team, TeamStatus } from '../../teams/team.entity.js';
import { Tournament, TournamentStatus } from '../../tournaments/tournament.entity.js';
import {
  TeamEvent, TeamRegisteredEvent, TeamUpdatedEvent, TournamentApprovedEvent, TournamentCompletedEvent, TournamentEvent,
  TournamentUpdatedEvent, TournamentWinnerChangedEvent,
} from '../events.js';
import { EventHandler, on } from './handler.js';
import { insertMissing } from './rows.js';

/** creates the tournament if we never heard of it (opened before stats-service first ran) */
async function setStatus(m: EntityManager, tournamentId: string, change: Partial<Tournament> & { status: TournamentStatus }) {
  await insertMissing(m, Tournament, [{ tournamentId, status: change.status }]);
  await m.update(Tournament, { tournamentId }, change);
}

/** the team is out: its rows go away, except those that already count something */
async function leave(m: EntityManager, teamId: string, status: TeamStatus) {
  await m.update(Team, { teamId }, { status });
  await m.delete(PlayerTournamentStats, {
    teamId, matchesPlayed: 0, starts: 0, goals: 0, ownGoals: 0, assists: 0, yellowCards: 0, redCards: 0,
  });
  await m.delete(TeamTournamentStats, { teamId, played: 0, yellowCards: 0, redCards: 0 });
}

export const competitionHandlers: Record<string, EventHandler> = {
  'competition.tournament_approved': on(TournamentApprovedEvent, async (m, { tournamentId, name, format }) => {
    await insertMissing(m, Tournament, [{ tournamentId, status: TournamentStatus.REGISTRATION_OPEN }]);
    await m.update(Tournament, { tournamentId }, { name, format: format ?? null });
  }),

  // also sent for drafts, which we don't know: it changes nothing then
  'competition.tournament_updated': on(TournamentUpdatedEvent, async (m, { tournamentId, name }) => {
    if (name) await m.update(Tournament, { tournamentId }, { name });
  }),

  'competition.tournament_started': on(TournamentEvent, (m, e) =>
    setStatus(m, e.tournamentId, { status: TournamentStatus.IN_PROGRESS, startedAt: new Date(e.occurredAt) }),
  ),

  'competition.tournament_completed': on(TournamentCompletedEvent, (m, e) =>
    setStatus(m, e.tournamentId, {
      status: TournamentStatus.COMPLETED,
      completedAt: new Date(e.occurredAt),
      winnerTeamId: e.winnerTeamId ?? null,
    }),
  ),

  // a corrected result changed the champion of a completed tournament
  'competition.tournament_winner_changed': on(TournamentWinnerChangedEvent, async (m, { tournamentId, winnerTeamId }) => {
    await m.update(Tournament, { tournamentId }, { winnerTeamId });
  }),

  // also sent for drafts (never opened), which have no statistics
  'competition.tournament_cancelled': on(TournamentEvent, async (m, { tournamentId }) => {
    await m.update(Tournament, { tournamentId }, { status: TournamentStatus.CANCELLED });
  }),

  // zero rows, so that a roster shows 0 instead of nothing
  'competition.team_registered': on(TeamRegisteredEvent, async (m, { tournamentId, teamId, name, players }) => {
    await insertMissing(m, Tournament, [{ tournamentId, status: TournamentStatus.REGISTRATION_OPEN }]);
    await m.upsert(Team, { teamId, tournamentId, name, status: TeamStatus.REGISTERED }, ['teamId']);
    await insertMissing(m, TeamTournamentStats, [{ tournamentId, teamId }]);
    const rows = [...new Set(players)].map((userId) => ({ tournamentId, userId, teamId }));
    if (rows.length) await m.upsert(PlayerTournamentStats, rows, ['tournamentId', 'userId']);
  }),

  // also sent for teams that are not registered yet: it changes nothing then
  'competition.team_updated': on(TeamUpdatedEvent, async (m, { teamId, name }) => {
    await m.update(Team, { teamId }, { name });
  }),

  'competition.team_withdrawn': on(TeamEvent, (m, e) => leave(m, e.teamId, TeamStatus.WITHDRAWN)),
  'competition.team_deleted': on(TeamEvent, (m, e) => leave(m, e.teamId, TeamStatus.DELETED)),
};
