import type { MatchTournament } from '../../api/matchQueries';
import type { Lineups, Match, MatchEvent } from '../../api/matchTypes';
import type { PlayerStats } from '../../api/statsTypes';

export type TournamentRow = PlayerStats['byTournament'][number];

// The team shown in the header: the one of a tournament being played, else the newest one.
export function currentRow(rows: readonly TournamentRow[], tournaments: Map<string, MatchTournament | undefined>): TournamentRow | undefined {
  return sortRows(rows.filter((row) => row.teamId), tournaments)[0];
}

// Tournaments being played first, then those still taking teams, then the finished ones; newest first in each group.
export function sortRows(rows: readonly TournamentRow[], tournaments: Map<string, MatchTournament | undefined>): TournamentRow[] {
  const rank = (row: TournamentRow) => {
    const status = tournaments.get(row.tournamentId)?.status;
    if (status === 'in_progress') return 0;
    if (status === 'registration_open' || status === 'registration_closed') return 1;
    return 2;
  };
  const started = (row: TournamentRow) => tournaments.get(row.tournamentId)?.startDate ?? '';
  return [...rows].sort((a, b) => rank(a) - rank(b) || started(b).localeCompare(started(a)));
}

export type Result = 'W' | 'D' | 'L';
export const resultLabels: Record<Result, string> = { W: 'Win', D: 'Draw', L: 'Loss' };

// The result for one side of a finished match. A knockout always has a winner; a league match may end level.
export function resultFor(match: Match, teamId: string): Result | undefined {
  if (match.status !== 'finished') return undefined;
  if (match.winnerTeamId) return match.winnerTeamId === teamId ? 'W' : 'L';
  if (match.homeScore === match.awayScore) return 'D';
  const homeWon = match.homeScore > match.awayScore;
  return (match.homeTeamId === teamId) === homeWon ? 'W' : 'L';
}

// Which of the player's teams played this match.
export function sideOf(match: Match, teamIds: ReadonlySet<string>): string | undefined {
  if (teamIds.has(match.homeTeamId)) return match.homeTeamId;
  if (teamIds.has(match.awayTeamId)) return match.awayTeamId;
  return undefined;
}

export type Part = {
  // from the lineups: in the first eleven, came on, stayed on the bench, or not in the squad
  role?: 'started' | 'came_on' | 'unused' | 'not_listed';
  on?: number;
  goals: number;
  ownGoals: number;
  assists: number;
  yellow: number;
  red: boolean;
};

// What one player did in one match.
export function partIn(userId: string, events: readonly MatchEvent[] | undefined, lineups: Lineups | undefined): Part {
  const part: Part = { goals: 0, ownGoals: 0, assists: 0, yellow: 0, red: false };
  for (const event of events ?? []) {
    if (event.type === 'goal' && event.playerId === userId) {
      if (event.ownGoal) part.ownGoals += 1;
      else part.goals += 1;
    }
    if (event.type === 'goal' && event.assistPlayerId === userId) part.assists += 1;
    if (event.type === 'card' && event.playerId === userId) {
      if (event.card === 'yellow') part.yellow += 1;
      if (event.card === 'red' || part.yellow > 1) part.red = true;
    }
    if (event.type === 'substitution' && event.playerInId === userId) part.on = event.minute;
  }
  if (lineups) {
    const listed = (key: 'starters' | 'bench') => lineups.home[key].includes(userId) || lineups.away[key].includes(userId);
    if (listed('starters')) part.role = 'started';
    else if (part.on !== undefined) part.role = 'came_on';
    else if (listed('bench')) part.role = 'unused';
    else part.role = 'not_listed';
  }
  return part;
}

const count = (value: number, one: string, many = `${one}s`) => `${value} ${value === 1 ? one : many}`;

// Short labels for a match row: "Hat-trick", "1 assist", "On 60'", "Unused sub"...
export function partLabels(part: Part): { text: string; tone: 'good' | 'bad' | 'quiet' }[] {
  const labels: { text: string; tone: 'good' | 'bad' | 'quiet' }[] = [];
  if (part.goals >= 3) labels.push({ text: part.goals === 3 ? 'Hat-trick' : `${part.goals} goals`, tone: 'good' });
  else if (part.goals > 0) labels.push({ text: count(part.goals, 'goal'), tone: 'good' });
  if (part.assists > 0) labels.push({ text: count(part.assists, 'assist'), tone: 'good' });
  if (part.ownGoals > 0) labels.push({ text: count(part.ownGoals, 'own goal'), tone: 'bad' });
  if (part.red) labels.push({ text: 'Sent off', tone: 'bad' });
  else if (part.yellow > 0) labels.push({ text: 'Booked', tone: 'bad' });
  if (part.role === 'came_on') labels.push({ text: `On ${part.on}'`, tone: 'quiet' });
  if (part.role === 'unused') labels.push({ text: 'Unused sub', tone: 'quiet' });
  if (part.role === 'not_listed') labels.push({ text: 'Not in squad', tone: 'quiet' });
  return labels;
}

// "1.25", "0", "2.5": one or two decimals when needed.
export const perMatch = (value: number, matches: number) => (matches > 0 ? (value / matches).toLocaleString('en', { maximumFractionDigits: 2 }) : '0');

export const matchTime = (match: Match) => match.startedAt ?? match.scheduledAt ?? '';
