import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ONLINE_FOR_MS, PresenceService } from './presence.service.js';

let presence: PresenceService;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-20T10:00:00Z') });
  presence = new PresenceService();
});
afterEach(() => vi.useRealTimers());

const online = (...ids: string[]) => [...presence.onlineAmong(ids)].sort();

it('online right after a call, and only that user', () => {
  presence.seen('a');
  expect(online('a', 'b')).toEqual(['a']);
});

it('stays online for 90 s, then goes offline', () => {
  presence.seen('a');
  vi.advanceTimersByTime(ONLINE_FOR_MS - 1);
  expect(online('a')).toEqual(['a']);
  vi.advanceTimersByTime(1);
  expect(online('a')).toEqual([]);
});

it('each call starts the 90 s again, so a heartbeat every 30 s keeps someone online', () => {
  presence.seen('a');
  for (let i = 0; i < 10; i++) {
    vi.advanceTimersByTime(30_000);
    presence.seen('a');
  }
  expect(online('a')).toEqual(['a']);
});

it('leave: offline at once, and online again with the next call', () => {
  presence.seen('a');
  presence.leave('a');
  expect(online('a')).toEqual([]);
  presence.seen('a');
  expect(online('a')).toEqual(['a']);
});

it('leave for someone never seen changes nothing', () => {
  presence.leave('x');
  expect(online('x')).toEqual([]);
});

it('an empty list gives an empty set', () => {
  expect(presence.onlineAmong([])).toEqual(new Set());
});

it('forgets the people not seen for 90 s, so the list does not grow', () => {
  presence.seen('old');
  vi.advanceTimersByTime(ONLINE_FOR_MS);
  presence.seen('new');   // the cleanup runs during a call, at most once every 90 s
  const kept = [...(presence as unknown as { lastSeen: Map<string, number> }).lastSeen.keys()];
  expect(kept).toEqual(['new']);
});
