import type { MatchTournament, TeamInfo } from '../../api/matchQueries';
import type { Match, MatchEvent } from '../../api/matchTypes';

// Strong shirt colors: white letters are readable on all of them.
const COLORS = ['#c0332a', '#2f62b3', '#6a4a9c', '#17706f', '#b3501c', '#0f6493', '#a03c70', '#3f7526', '#7d5226', '#334a7d'];

function colorIndex(teamId: string): number {
  let sum = 0;
  for (const char of teamId) sum = (sum * 31 + char.charCodeAt(0)) % 9973;
  return sum % COLORS.length;
}

export const teamColor = (teamId: string): string => COLORS[colorIndex(teamId)];

export type Side = { id: string; name: string; logoUrl: string | null; color: string; score: number };
export type Sides = { home: Side; away: Side };

// A team from competition-service, drawn as a crest
export const crestOf = ({ id, name, logoUrl }: { id: string; name: string; logoUrl: string | null }): Side =>
  ({ id, name, logoUrl, color: teamColor(id), score: 0 });

// A team keeps its color everywhere, except against a team with the same one.
export function sidesOf(match: Match, tournament: MatchTournament | undefined): Sides {
  const home = colorIndex(match.homeTeamId);
  const away = colorIndex(match.awayTeamId);
  const side = (id: string, color: number, score: number): Side => {
    const team: TeamInfo | undefined = tournament?.teams.get(id);
    return { id, name: team?.name ?? 'Team', logoUrl: team?.logoUrl ?? null, color: COLORS[color % COLORS.length], score };
  };
  return {
    home: side(match.homeTeamId, home, match.homeScore),
    away: side(match.awayTeamId, home === away ? away + 1 : away, match.awayScore),
  };
}

export function roundName(match: Match, tournament: MatchTournament | undefined): string {
  if (match.round === null) return '';
  return tournament?.rounds.get(match.round) ?? `Round ${match.round}`;
}

// When it was really played, else when it is planned.
export function matchDate(match: Match): Date | null {
  const value = match.startedAt ?? match.scheduledAt;
  return value ? new Date(value) : null;
}

const timeOf = (match: Match) => matchDate(match)?.getTime() ?? Infinity;

// Oldest first in all and next, newest first in live and finished. next: only what has a date and is still to come.
export function sortMatches(matches: readonly Match[], now: Date) {
  const all = matches.filter((match) => match.status !== 'cancelled').sort((a, b) => timeOf(a) - timeOf(b));
  return {
    all,
    live: all.filter((match) => match.status === 'live').reverse(),
    next: all.filter((match) => match.status === 'scheduled' && matchDate(match) && timeOf(match) >= now.getTime()),
    finished: all.filter((match) => match.status === 'finished').reverse(),
  };
}

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export const formatDay = (date: Date | null) => (date ? shortDate.format(date) : 'Date to be confirmed');
export const formatTime = (date: Date) => time.format(date);
export const formatKickOff = (date: Date | null) => (date ? `${longDate.format(date)}, ${time.format(date)}` : 'Date to be confirmed');

// The viewer's own calendar day, as a sortable key.
export function dayKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

// A live match shows no minute to watchers: match-service only knows the kick-off, and the halves are kept on the
// device of the person running the match (pages/workspace/matchControl.ts).
export function statusTag(match: Match): string {
  if (match.status === 'live') return 'Live';
  if (match.status === 'finished') return 'FT';
  if (match.status === 'cancelled') return 'Off';
  const date = matchDate(match);
  return date ? formatTime(date) : 'TBC';
}

// How a match was decided, when the score does not say it.
export function resultNote(match: Match, { home, away }: Sides): string {
  if (match.status !== 'finished') return '';
  if (match.awarded && match.winnerTeamId) return `${match.winnerTeamId === home.id ? home.name : away.name} awarded the win`;
  if (match.decidedBy === 'extra_time') return 'After extra time';
  if (match.decidedBy !== 'penalties') return '';
  const homeWon = match.winnerTeamId === home.id;
  const [won, lost] = homeWon ? [match.penaltiesHome, match.penaltiesAway] : [match.penaltiesAway, match.penaltiesHome];
  return `${(homeWon ? home : away).name} won ${won}–${lost} on penalties`;
}

export type Scorer = { playerId: string; ownGoal: boolean; minutes: number[] };

// The goals a team gets, one line per scorer.
export function scorersOf(events: readonly MatchEvent[], teamId: string): Scorer[] {
  const scorers: Scorer[] = [];
  for (const event of events) {
    if (event.type !== 'goal' || event.teamId !== teamId) continue;
    const known = scorers.find((scorer) => scorer.playerId === event.playerId && scorer.ownGoal === event.ownGoal);
    if (known) known.minutes.push(event.minute);
    else scorers.push({ playerId: event.playerId, ownGoal: event.ownGoal, minutes: [event.minute] });
  }
  return scorers;
}

// A player's second yellow card sends them off, like a red one.
export function isSecondYellow(events: readonly MatchEvent[], card: MatchEvent): boolean {
  if (card.card !== 'yellow') return false;
  return events.find((event) => event.card === 'yellow' && event.playerId === card.playerId)?.id !== card.id;
}

export type PlayerMarks = { goals: number; yellow: number; red: boolean; off?: number; on?: number };

// What happened to each player, for the lineups.
export function marksOf(events: readonly MatchEvent[]): Map<string, PlayerMarks> {
  const marks = new Map<string, PlayerMarks>();
  const of = (id: string) => {
    const known = marks.get(id) ?? { goals: 0, yellow: 0, red: false };
    marks.set(id, known);
    return known;
  };
  for (const event of events) {
    const player = of(event.playerId);
    if (event.type === 'goal' && !event.ownGoal) player.goals += 1;
    if (event.type === 'card' && event.card === 'yellow') player.yellow += 1;
    if (player.yellow > 1) player.red = true;
    if (event.type === 'card' && event.card === 'red') player.red = true;
    if (event.type === 'substitution') {
      player.off = event.minute;
      if (event.playerInId) of(event.playerInId).on = event.minute;
    }
  }
  return marks;
}
