/** what one finished match adds to a team */
export interface TeamResult {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheets: number;
}

interface FinishedMatch {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerTeamId?: string | null;
}

/**
 * The higher score wins. With equal scores, winnerTeamId decides: the team that won the penalty shoot-out gets a
 * win and the other one a loss. Without a winner it is a draw (league).
 */
export function matchResult(match: FinishedMatch): { home: TeamResult; away: TeamResult } {
  const { homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId } = match;
  const shootOut = winnerTeamId === homeTeamId ? 1 : winnerTeamId === awayTeamId ? -1 : 0;
  const outcome = Math.sign(homeScore - awayScore) || shootOut;
  return { home: side(homeScore, awayScore, outcome), away: side(awayScore, homeScore, -outcome) };
}

/** outcome > 0: won, < 0: lost, 0: drawn */
function side(goalsFor: number, goalsAgainst: number, outcome: number): TeamResult {
  return {
    played: 1,
    won: outcome > 0 ? 1 : 0,
    drawn: outcome === 0 ? 1 : 0,
    lost: outcome < 0 ? 1 : 0,
    goalsFor,
    goalsAgainst,
    cleanSheets: goalsAgainst === 0 ? 1 : 0,
  };
}
