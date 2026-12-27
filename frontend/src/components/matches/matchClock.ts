import { useEffect, useState } from 'react';
import type { Match } from '../../api/matchTypes';

// The match clock, shared by the match control screen and the public match page.
// match-service only stores the kick-off time (startedAt). The times of half-time and of the second half (Periods)
// are known only on the device of the person running the match (pages/workspace/matchControl.ts readPeriods).

// The latest minute match-service accepts (lib/matchRules.js maxMinute): two halves plus a third of a half of stoppage
// time each, plus extra time in a knockout.
export function maxMinute(match: Match): number {
  const half = match.halfDurationMinutes || 45;
  const third = Math.ceil(half / 3);
  const normal = 2 * half + 2 * third;
  return match.knockout ? normal + 2 * third : normal;
}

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

// The time now, moved on each time the clock reaches a new minute counted from `from` (the kick-off, or the start
// of the half being played). null: the clock is stopped, the time is not moved.
export function useMinuteTicks(from: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (from === null) return;
    const current = Date.now();
    // a time read more than a second ago (the match has just kicked off): move it at once
    const wait = current - now > 1000 ? 0 : MINUTE - (((current - from) % MINUTE) + MINUTE) % MINUTE + 50;
    const timer = window.setTimeout(() => setNow(Date.now()), wait);
    return () => window.clearTimeout(timer);
  }, [from, now]);
  return now;
}

// The minute shown to people watching a live match. match-service does not say yet when half-time comes, so after
// the first half's length any minute would be a guess (the break is not known): none is shown then.
export function watcherMinute(match: Match, now: number): string | undefined {
  const clock = clockOf(match, {}, now);
  return clock.label.includes('+') ? undefined : clock.label;
}
