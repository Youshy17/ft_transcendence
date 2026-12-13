import { unprocessable } from '../common/errors.js';
import { DecidedBy } from './fixture.types.js';

export interface ResultInput {
  homeScore: number;
  awayScore: number;
  winnerTeamId?: string | null;
  decidedBy?: DecidedBy | null;
}

/** who won and how; a knockout always has a winner, a league match may be a draw (null) */
export function decideWinner(
  f: { homeTeamId: string; awayTeamId: string },
  r: ResultInput,
  knockout: boolean,
): { winnerTeamId: string | null; decidedBy: DecidedBy } {
  if (r.homeScore !== r.awayScore) {
    const winnerTeamId = r.homeScore > r.awayScore ? f.homeTeamId : f.awayTeamId;
    if (r.winnerTeamId && r.winnerTeamId !== winnerTeamId) {
      throw unprocessable('invalid_winner', 'The winner does not match the score.', { winnerTeamId: r.winnerTeamId });
    }
    return { winnerTeamId, decidedBy: r.decidedBy ?? DecidedBy.REGULAR };
  }
  if (!knockout) {
    if (r.winnerTeamId) throw unprocessable('invalid_winner', 'A league match that ends level has no winner.');
    return { winnerTeamId: null, decidedBy: DecidedBy.REGULAR };
  }
  if (r.winnerTeamId !== f.homeTeamId && r.winnerTeamId !== f.awayTeamId) {
    throw unprocessable('knockout_needs_winner', 'A knockout match cannot end in a draw: winnerTeamId must be one of its two teams.', {
      homeTeamId: f.homeTeamId,
      awayTeamId: f.awayTeamId,
    });
  }
  return { winnerTeamId: r.winnerTeamId, decidedBy: DecidedBy.PENALTIES };
}
