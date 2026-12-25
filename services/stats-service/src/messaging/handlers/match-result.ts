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
 * winnerTeamId decides: a penalty shoot-out, or a win awarded after the match whatever the score.
 * Without one, the higher score wins, and equal scores are a draw, which only happens in a league.
 */
export function matchResult(match: FinishedMatch): { home: TeamResult; away: TeamResult } {
  const { homeTeamId, awayTeamId, homeScore, awayScore, winnerTeamId } = match;
  const winner = winnerTeamId === homeTeamId ? 1 : winnerTeamId === awayTeamId ? -1 : 0;
  const outcome = winner || Math.sign(homeScore - awayScore);
  return { home: side(homeScore, awayScore, outcome), away: side(awayScore, homeScore, -outcome) };
}

/** what to add to each team when a result is replaced by a corrected one (played stays the same) */
export function resultChange(before: FinishedMatch, after: FinishedMatch): { home: TeamResult; away: TeamResult } {
  const [old, now] = [matchResult(before), matchResult(after)];
  const diff = (a: TeamResult, b: TeamResult) =>
    Object.fromEntries(Object.keys(a).map((k) => [k, b[k as keyof TeamResult] - a[k as keyof TeamResult]])) as unknown as TeamResult;
  return { home: diff(old.home, now.home), away: diff(old.away, now.away) };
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
