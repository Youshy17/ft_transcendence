import { apiErrorCode, apiErrorText } from '../../api/errors';
import type { TeamMember } from '../../api/competitionTypes';
import { sortEvents } from '../../api/matchSocket';
import type { Lineup, Lineups, Match, MatchEvent } from '../../api/matchTypes';
import type { Sides } from '../../components/matches/matchModel';

// What the match control stages share. Rosters come from competition-service, names from user-service.
export type ControlData = {
  match: Match;
  sides: Sides;
  events: MatchEvent[];
  lineups: Lineups;
  rosters: { home: TeamMember[]; away: TeamMember[] };
  nameOf: (userId: string) => string;
  // starters a team usually puts out: the tournament's minimum players per team
  expectedStarters: number;
  tournamentPath: string;
};

export type SideKey = 'home' | 'away';
export const sideKeys: readonly SideKey[] = ['home', 'away'];
export const otherSide = (side: SideKey): SideKey => (side === 'home' ? 'away' : 'home');

export type Role = 'starter' | 'bench' | 'out';
export type EventKind = 'goal' | 'yellow' | 'red' | 'sub';
export const eventLabels: Record<EventKind, string> = { goal: 'Goal', yellow: 'Yellow card', red: 'Red card', sub: 'Substitution' };

export function kindOf(event: MatchEvent): EventKind {
  if (event.type === 'goal') return 'goal';
  if (event.type === 'substitution') return 'sub';
  return event.card === 'red' ? 'red' : 'yellow';
}

// One line about an event, for the timeline and the undo bar.
// Yellow cards that were a player's second, which sent them off.
export function secondYellows(events: readonly MatchEvent[]): Set<string> {
  const booked = new Set<string>();
  const second = new Set<string>();
  for (const event of sortEvents(events)) {
    if (event.type !== 'card' || event.card !== 'yellow') continue;
    if (booked.has(event.playerId)) second.add(event.id);
    booked.add(event.playerId);
  }
  return second;
}

export function describeEvent(event: MatchEvent, nameOf: (id: string) => string, secondYellow = false): { title: string; detail: string } {
  const kind = kindOf(event);
  if (kind === 'sub') return { title: `${nameOf(event.playerInId ?? '')} on`, detail: `${nameOf(event.playerId)} off` };
  if (kind === 'goal') {
    const detail = event.ownGoal ? 'Own goal' : event.assistPlayerId ? `Assist: ${nameOf(event.assistPlayerId)}` : 'Goal';
    return { title: nameOf(event.playerId), detail };
  }
  return { title: nameOf(event.playerId), detail: secondYellow ? 'Second yellow · sent off' : eventLabels[kind] };
}

// Roles for the lineup picker, from the saved lineup. With none saved yet, everyone starts on the bench.
export function rolesFrom(roster: readonly TeamMember[], lineup: Lineup): Record<string, Role> {
  const saved = lineup.starters.length > 0;
  return Object.fromEntries(roster.map(({ userId }) => [userId,
    lineup.starters.includes(userId) ? 'starter' : lineup.bench.includes(userId) || !saved ? 'bench' : 'out']));
}

export function lineupOf(roles: Record<string, Role>, teamId: string): Lineup {
  const pick = (role: Role) => Object.keys(roles).filter((id) => roles[id] === role);
  return { teamId, starters: pick('starter'), bench: pick('bench') };
}

// Who is on the pitch now. The same replay as match-service (lib/matchRules.js): a red card or a second yellow sends a
// player off, and a substitute comes on once.
export type Pitch = { onPitch: string[]; cameOn: Set<string>; sentOff: string[]; booked: Set<string> };

export function pitchOf(lineup: Lineup, events: readonly MatchEvent[]): Pitch {
  let onPitch = [...lineup.starters];
  const cameOn = new Set<string>();
  const sentOff: string[] = [];
  const yellows = new Map<string, number>();
  for (const event of sortEvents(events)) {
    if (event.teamId !== lineup.teamId) continue;
    if (event.type === 'card') {
      const count = (yellows.get(event.playerId) ?? 0) + (event.card === 'yellow' ? 1 : 0);
      yellows.set(event.playerId, count);
      if (event.card === 'red' || count >= 2) {
        onPitch = onPitch.filter((id) => id !== event.playerId);
        sentOff.push(event.playerId);
      }
    }
    if (event.type === 'substitution' && event.playerInId) {
      onPitch = [...onPitch.filter((id) => id !== event.playerId), event.playerInId];
      cameOn.add(event.playerInId);
    }
  }
  const booked = new Set([...yellows].filter(([id, count]) => count === 1 && !sentOff.includes(id)).map(([id]) => id));
  return { onPitch, cameOn, sentOff, booked };
}

// The latest minute match-service accepts (lib/matchRules.js maxMinute): two halves plus a third of a half of stoppage
// time each, plus extra time in a knockout.
export function maxMinute(match: Match): number {
  const half = match.halfDurationMinutes || 45;
  const third = Math.ceil(half / 3);
  const normal = 2 * half + 2 * third;
  return match.knockout ? normal + 2 * third : normal;
}

// ---------- the clock ----------
// match-service only knows the kick-off time. Half-time and the start of the second half (or extra time) are kept on
// this device, to work out the minute to suggest. The minute itself can always be changed before saving.

export type Periods = { halfTimeAt?: number; secondHalfAt?: number; extraTimeAt?: number };
export type Period = 'first' | 'half_time' | 'second' | 'extra';
export type Clock = { period: Period; minute: number; label: string };
export const periodLabels: Record<Period, string> = { first: '1st half', half_time: 'Half-time', second: '2nd half', extra: 'Extra time' };

const MINUTE = 60_000;

// Stoppage time shows as 45+2 and is saved as the last minute of the half, so the timeline stays in order.
function withStoppage(period: Period, minute: number, end: number): Clock {
  return minute > end ? { period, minute: end, label: `${end}+${minute - end}'` } : { period, minute, label: `${minute}'` };
}

export function clockOf(match: Match, periods: Periods, now: number): Clock {
  const half = match.halfDurationMinutes || 45;
  // football counts the minute being played: 0:30 is the 1st minute
  const since = (at: number) => Math.max(1, Math.floor((now - at) / MINUTE) + 1);
  if (periods.extraTimeAt) {
    const minute = Math.min(2 * half + since(periods.extraTimeAt), maxMinute(match));
    return { period: 'extra', minute, label: `${minute}'` };
  }
  if (periods.secondHalfAt) return withStoppage('second', half + since(periods.secondHalfAt), 2 * half);
  if (periods.halfTimeAt) return { period: 'half_time', minute: half, label: 'HT' };
  const kickOff = match.startedAt ? Date.parse(match.startedAt) : now;
  return withStoppage('first', since(kickOff), half);
}

const periodsKey = (matchId: string) => `pitch.match-periods.${matchId}`;

export function readPeriods(matchId: string): Periods {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(periodsKey(matchId)) ?? '{}');
    if (!value || typeof value !== 'object') return {};
    const record = value as Record<string, unknown>;
    const time = (name: string) => (typeof record[name] === 'number' ? record[name] : undefined);
    return { halfTimeAt: time('halfTimeAt'), secondHalfAt: time('secondHalfAt'), extraTimeAt: time('extraTimeAt') };
  } catch {
    return {};
  }
}

export function savePeriods(matchId: string, periods: Periods | null) {
  try {
    if (periods) localStorage.setItem(periodsKey(matchId), JSON.stringify(periods));
    else localStorage.removeItem(periodsKey(matchId));
  } catch {
    // storage blocked (private mode): the clock still works until the page is reloaded
  }
}

// ---------- errors ----------

const errorTexts: Record<string, string> = {
  lineup_missing: 'Both teams need at least one starter before kick-off.',
  player_not_on_pitch: 'That player is not on the pitch any more. The lists are up to date now: pick again.',
  invalid_assist: 'The assist must come from a teammate who is on the pitch.',
  player_not_on_bench: 'That player is not on the bench.',
  player_already_used: 'That substitute has already come on.',
  player_not_in_team: 'Some players are no longer in this team. Reload the page and pick again.',
  knockout_needs_winner: 'A level knockout match needs the penalty shootout score.',
  penalties_must_differ: 'The penalty scores can’t be level.',
  penalties_not_allowed: 'Penalties are only for a knockout match that ends level.',
  event_has_dependents: 'Remove the later events that depend on this one first, such as a goal by the substitute.',
  match_not_live: 'This match is not live any more.',
  match_not_scheduled: 'This match has already kicked off.',
  forbidden: 'Only an admin, the tournament’s organizer or one of its moderators can run this match.',
  dependency_unavailable: 'The team lists could not be checked just now. Please try again.',
};

export function matchErrorText(error: unknown): string {
  const code = apiErrorCode(error);
  return (code && errorTexts[code]) || apiErrorText(error);
}
