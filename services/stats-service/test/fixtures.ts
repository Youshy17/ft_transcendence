import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { StatsEventsConsumer } from '../src/messaging/stats-events.consumer.js';
import { PlayersService } from '../src/players/players.service.js';
import { TeamsService } from '../src/teams/teams.service.js';
import { TournamentsService } from '../src/tournaments/tournaments.service.js';

export const uuids = (n: number) => Array.from({ length: n }, () => randomUUID());

/** the envelope every publisher adds */
export const envelope = (data: object) => ({
  eventId: randomUUID(), v: 1, occurredAt: '2026-12-10T18:00:00.000Z', actorId: null, notify: [], ...data,
});

/** sends events the way RabbitMQ would, and reads the answers of the API */
export function world(db: DataSource) {
  const consumer = new StatsEventsConsumer({ enabled: false } as any, db);
  const teams = new TeamsService(db);
  return {
    players: new PlayersService(db),
    teams,
    tournaments: new TournamentsService(db, teams),
    deliver: (key: string, event: unknown) => consumer.handle(key, event),
    send: (key: string, data: object) => consumer.handle(key, envelope(data)),
  };
}
export type World = ReturnType<typeof world>;

/** a tournament with two teams of three players each */
export async function cup(w: World) {
  const [tournamentId, A, B] = uuids(3);
  const [a1, a2, a3, b1, b2, b3] = uuids(6);
  await w.send('competition.tournament_approved', { tournamentId, name: 'Cup', format: 'single_elimination' });
  await w.send('competition.team_registered', { tournamentId, teamId: A, name: 'Alpha', players: [a1, a2, a3] });
  await w.send('competition.team_registered', { tournamentId, teamId: B, name: 'Beta', players: [b1, b2, b3] });

  /** the events of one match: Alpha (home, a1 and a2 start) against Beta (away, b1 and b2 start) */
  function match() {
    const [matchId] = uuids(1);
    const base = { matchId, tournamentId };
    const teamsOf = { ...base, homeTeamId: A, awayTeamId: B };
    const timeline = async (key: string, data: object) => {
      const [matchEventId] = uuids(1);
      await w.send(key, { ...base, matchEventId, minute: 10, ...data });
      return matchEventId;
    };
    return {
      matchId,
      start: () =>
        w.send('match.started', { ...teamsOf, lineups: { home: { starters: [a1, a2], bench: [a3] }, away: { starters: [b1, b2], bench: [b3] } } }),
      goal: (teamId: string, playerId: string, more: object = {}) => timeline('match.goal_scored', { teamId, playerId, ownGoal: false, ...more }),
      card: (teamId: string, playerId: string, card: string) => timeline('match.card_given', { teamId, playerId, card }),
      sub: (teamId: string, playerOutId: string, playerInId: string) => timeline('match.substitution', { teamId, playerOutId, playerInId }),
      undo: (matchEventId: string, type: string) => w.send('match.event_deleted', { ...base, matchEventId, type }),
      finish: (homeScore: number, awayScore: number, winnerTeamId: string | null = null) =>
        w.send('match.finished', { ...teamsOf, homeScore, awayScore, winnerTeamId, decidedBy: 'regular' }),
      cancel: () => w.send('match.cancelled', base),
      correct: (homeScore: number, awayScore: number, winnerTeamId: string | null, previous: object) =>
        w.send('match.result_corrected', { ...teamsOf, homeScore, awayScore, winnerTeamId, decidedBy: 'regular', awarded: false, previous }),
    };
  }
  return { tournamentId, A, B, a1, a2, a3, b1, b2, b3, match };
}
