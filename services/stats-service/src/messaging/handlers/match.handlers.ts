import { Logger } from '@nestjs/common';
import { EntityManager, In, IsNull } from 'typeorm';
import { AppliedMatchEvent, Card, LedgerType } from '../../ledger/applied-match-event.entity.js';
import { CountedResult } from '../../ledger/counted-result.entity.js';
import { MatchAppearance } from '../../players/match-appearance.entity.js';
import { PlayerTournamentStats } from '../../players/player-tournament-stats.entity.js';
import { TeamTournamentStats } from '../../teams/team-tournament-stats.entity.js';
import { Tournament } from '../../tournaments/tournament.entity.js';
import {
  CardGivenEvent, EventDeletedEvent, GoalScoredEvent, MatchEvent, MatchFinishedEvent, MatchResultCorrectedEvent, MatchStartedEvent,
  SubstitutionEvent,
} from '../events.js';
import { BadMessageError } from '../rabbit.service.js';
import { EventHandler, on } from './handler.js';
import { matchResult, resultChange } from './match-result.js';
import { add, ensureMatchRows, ensurePlayers, insertMissing } from './rows.js';

const logger = new Logger('MatchHandlers');

/**
 * Adds a goal or a card to the counters (sign = 1), or takes it away again (sign = -1).
 * Team goals are not here: they come from the final score, in match.finished.
 */
async function count(m: EntityManager, e: AppliedMatchEvent, sign: 1 | -1): Promise<void> {
  const { tournamentId, teamId } = e;
  const player = { tournamentId, userId: e.playerId };
  if (e.type === LedgerType.GOAL) {
    await add(m, PlayerTournamentStats, player, e.ownGoal ? { ownGoals: sign } : { goals: sign });
    if (e.assistPlayerId) await add(m, PlayerTournamentStats, { tournamentId, userId: e.assistPlayerId }, { assists: sign });
  } else {
    const counter = e.card === Card.RED ? { redCards: sign } : { yellowCards: sign };
    await add(m, PlayerTournamentStats, player, counter);
    await add(m, TeamTournamentStats, { tournamentId, teamId }, counter);
  }
}

/** saves the event in the ledger and counts it; the same goal sent in two messages counts once */
async function record(m: EntityManager, entry: Omit<AppliedMatchEvent, 'reversedAt'>): Promise<void> {
  if (await insertMissing(m, AppliedMatchEvent, [entry])) await count(m, { ...entry, reversedAt: null }, 1);
  else logger.warn(`${entry.type} ${entry.matchEventId} was already counted`);
}

async function reverse(m: EntityManager, entry: AppliedMatchEvent): Promise<void> {
  const res = await m.update(AppliedMatchEvent, { matchEventId: entry.matchEventId, reversedAt: IsNull() }, { reversedAt: new Date() });
  if (res.affected) await count(m, entry, -1);
}

/** a finished match always has counted appearances: match-service needs both lineups to start it */
const isFinished = (m: EntityManager, matchId: string) => m.existsBy(MatchAppearance, { matchId, counted: true });

/** an own goal names the team that gets it, so the player's own team comes from the lineup */
async function teamInMatch(m: EntityManager, matchId: string, userId: string): Promise<string | null> {
  return (await m.findOneBy(MatchAppearance, { matchId, userId }))?.teamId ?? null;
}

export const matchHandlers: Record<string, EventHandler> = {
  'match.started': on(MatchStartedEvent, async (m, { matchId, tournamentId, homeTeamId, awayTeamId, lineups }) => {
    await ensureMatchRows(m, tournamentId, [homeTeamId, awayTeamId]);
    for (const [teamId, starters] of [[homeTeamId, lineups.home.starters], [awayTeamId, lineups.away.starters]] as const) {
      await ensurePlayers(m, tournamentId, teamId, starters);
      await insertMissing(m, MatchAppearance, starters.map((userId) => ({ matchId, userId, tournamentId, teamId, started: true })));
    }
  }),

  'match.substitution': on(SubstitutionEvent, async (m, { matchId, tournamentId, teamId, playerInId, matchEventId }) => {
    await ensureMatchRows(m, tournamentId, [teamId]);
    await ensurePlayers(m, tournamentId, teamId, [playerInId]);
    await insertMissing(m, MatchAppearance, [{ matchId, userId: playerInId, tournamentId, teamId, started: false, matchEventId }]);
  }),

  'match.goal_scored': on(GoalScoredEvent, async (m, e) => {
    const { matchId, tournamentId, matchEventId, teamId, playerId } = e;
    const ownGoal = e.ownGoal ?? false;
    const assistPlayerId = ownGoal ? null : (e.assistPlayerId ?? null);
    await ensureMatchRows(m, tournamentId, [teamId]);
    await ensurePlayers(m, tournamentId, ownGoal ? await teamInMatch(m, matchId, playerId) : teamId, [playerId]);
    if (assistPlayerId) await ensurePlayers(m, tournamentId, teamId, [assistPlayerId]);
    await record(m, { matchEventId, matchId, tournamentId, type: LedgerType.GOAL, teamId, playerId, assistPlayerId, ownGoal, card: null });
  }),

  'match.card_given': on(CardGivenEvent, async (m, { matchId, tournamentId, matchEventId, teamId, playerId, card }) => {
    await ensureMatchRows(m, tournamentId, [teamId]);
    await ensurePlayers(m, tournamentId, teamId, [playerId]);
    await record(m, {
      matchEventId, matchId, tournamentId, type: LedgerType.CARD, teamId, playerId, assistPlayerId: null, ownGoal: false, card,
    });
  }),

  'match.event_deleted': on(EventDeletedEvent, async (m, { matchEventId, type }) => {
    if (type === 'substitution') {
      await m.delete(MatchAppearance, { matchEventId, counted: false });
      return;
    }
    const entry = await m.findOneBy(AppliedMatchEvent, { matchEventId });
    if (entry) await reverse(m, entry);
    else logger.warn(`${type} ${matchEventId} was never counted, nothing to undo`);
  }),

  'match.finished': on(MatchFinishedEvent, async (m, e) => {
    const { matchId, tournamentId, homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId } = e;
    if (homeTeamId === awayTeamId) throw new BadMessageError('homeTeamId and awayTeamId are the same');
    if (winnerTeamId && winnerTeamId !== homeTeamId && winnerTeamId !== awayTeamId) {
      throw new BadMessageError('winnerTeamId did not play this match');
    }
    if (await isFinished(m, matchId)) {
      logger.warn(`match ${matchId} was already counted`);
      return;
    }

    const { home, away } = matchResult(e);
    await ensureMatchRows(m, tournamentId, [homeTeamId, awayTeamId]);
    await add(m, TeamTournamentStats, { tournamentId, teamId: homeTeamId }, home);
    await add(m, TeamTournamentStats, { tournamentId, teamId: awayTeamId }, away);
    await add(m, Tournament, { tournamentId }, { matchesPlayed: 1, goals: homeScore + awayScore });

    const appearances = await m.findBy(MatchAppearance, { matchId });
    const ids = (started: boolean) => In(appearances.filter((a) => a.started === started).map((a) => a.userId));
    await add(m, PlayerTournamentStats, { tournamentId, userId: ids(true) }, { matchesPlayed: 1, starts: 1 });
    await add(m, PlayerTournamentStats, { tournamentId, userId: ids(false) }, { matchesPlayed: 1 });
    await m.update(MatchAppearance, { matchId }, { counted: true });
    await insertMissing(m, CountedResult, [
      { matchId, tournamentId, homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId: winnerTeamId ?? null },
    ]);
  }),

  // a finished match was corrected: take away the result it added and add the new one.
  // Goals and cards come in their own messages; matches played do not change.
  'match.result_corrected': on(MatchResultCorrectedEvent, async (m, e) => {
    const { matchId, tournamentId, homeTeamId, awayTeamId, homeScore, awayScore } = e;
    const winnerTeamId = e.winnerTeamId ?? null;
    if (winnerTeamId && winnerTeamId !== homeTeamId && winnerTeamId !== awayTeamId) {
      throw new BadMessageError('winnerTeamId did not play this match');
    }
    if (!(await isFinished(m, matchId))) {
      logger.warn(`match ${matchId} was never counted, nothing to correct`);
      return;
    }
    // counted before match_results existed: the message says what it was
    const counted = await m.findOneBy(CountedResult, { matchId });
    const before = counted ?? { homeTeamId, awayTeamId, ...e.previous, winnerTeamId: e.previous.winnerTeamId ?? null };
    if (before.homeTeamId !== homeTeamId || before.awayTeamId !== awayTeamId) {
      throw new BadMessageError('the teams are not those of the counted match');
    }
    const after = { homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId };
    const { home, away } = resultChange(before, after);
    await add(m, TeamTournamentStats, { tournamentId, teamId: homeTeamId }, home);
    await add(m, TeamTournamentStats, { tournamentId, teamId: awayTeamId }, away);
    await add(m, Tournament, { tournamentId }, { goals: homeScore + awayScore - before.homeScore - before.awayScore });
    await m.upsert(CountedResult, { matchId, tournamentId, ...after }, ['matchId']);
  }),

  // a cancelled match adds nothing: its goals and cards were counted live, so they are taken away
  'match.cancelled': on(MatchEvent, async (m, { matchId }) => {
    if (await isFinished(m, matchId)) {
      logger.warn(`match ${matchId} is finished, its statistics stay`);
      return;
    }
    await m.delete(MatchAppearance, { matchId });
    for (const entry of await m.findBy(AppliedMatchEvent, { matchId, reversedAt: IsNull() })) await reverse(m, entry);
  }),
};
