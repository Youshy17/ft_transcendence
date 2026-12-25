export interface StandingTeam {
  id: string;
  name: string;
}
/** a finished league match */
export interface StandingResult {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  // decides the match when set, so a win awarded after the match counts whatever the score
  winnerTeamId?: string | null;
}
export interface Points {
  win: number;
  draw: number;
  loss: number;
}
export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

/**
 * League table, computed from the finished matches (never stored).
 * Order: points, goal difference, goals for, points in the matches between the tied teams, name.
 */
export function standings(teams: StandingTeam[], results: StandingResult[], points: Points): StandingRow[] {
  const rows = table(teams, results, points);
  const equal = (a: StandingRow, b: StandingRow) =>
    a.points === b.points && a.goalDiff === b.goalDiff && a.goalsFor === b.goalsFor;
  rows.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor);

  const out: StandingRow[] = [];
  for (let i = 0; i < rows.length; ) {
    let end = i + 1;
    while (end < rows.length && equal(rows[i], rows[end])) end++;
    const tied = rows.slice(i, end);
    const ids = new Set(tied.map((r) => r.teamId));
    const between = results.filter((r) => ids.has(r.homeTeamId) && ids.has(r.awayTeamId));
    const headToHead = new Map(
      table(tied.map((r) => ({ id: r.teamId, name: r.teamName })), between, points).map((r) => [r.teamId, r.points]),
    );
    tied.sort(
      (a, b) => headToHead.get(b.teamId) - headToHead.get(a.teamId) || a.teamName.localeCompare(b.teamName, 'en'),
    );
    out.push(...tied);
    i = end;
  }
  return out.map((r, i) => ({ ...r, rank: i + 1 }));
}

function table(teams: StandingTeam[], results: StandingResult[], points: Points): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    teams.map((t) => [
      t.id,
      {
        rank: 0, teamId: t.id, teamName: t.name, played: 0, won: 0, drawn: 0, lost: 0,
        goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0,
      },
    ]),
  );
  // outcome > 0: won, 0: drawn, < 0: lost
  const add = (teamId: string, scored: number, conceded: number, outcome: number) => {
    const r = rows.get(teamId);
    if (!r) return;
    r.played++;
    r.goalsFor += scored;
    r.goalsAgainst += conceded;
    r.goalDiff = r.goalsFor - r.goalsAgainst;
    if (outcome > 0) { r.won++; r.points += points.win; }
    else if (outcome === 0) { r.drawn++; r.points += points.draw; }
    else { r.lost++; r.points += points.loss; }
  };
  for (const r of results) {
    const outcome = r.winnerTeamId ? (r.winnerTeamId === r.homeTeamId ? 1 : -1) : Math.sign(r.homeScore - r.awayScore);
    add(r.homeTeamId, r.homeScore, r.awayScore, outcome);
    add(r.awayTeamId, r.awayScore, r.homeScore, -outcome);
  }
  return [...rows.values()];
}
