import { describe, expect, it } from 'vitest';
import type { Friendship } from './entities/friendship.entity.js';
import { relationshipFor } from './relationship.js';

const now = new Date('2026-12-10T12:00:00Z');
const later = new Date('2027-01-09T12:00:00Z');
const row = (data: object) => ({ id: 'r1', requesterId: 'ana', addresseeId: 'bob', blockedById: null, cooldownUntil: null, ...data }) as Friendship;

describe('relationshipFor', () => {
  it.each([
    ['no row', null, { status: 'none' }, { status: 'none' }],
    ['pending', row({ status: 'pending' }), { status: 'pending_outgoing', requestId: 'r1' }, { status: 'pending_incoming', requestId: 'r1' }],
    ['friends', row({ status: 'accepted' }), { status: 'friends' }, { status: 'friends' }],
    ['blocked by ana', row({ status: 'blocked', blockedById: 'ana' }), { status: 'blocked_by_me' }, { status: 'none' }],
    ['blocked by bob', row({ status: 'blocked', blockedById: 'bob' }), { status: 'none' }, { status: 'blocked_by_me' }],
    ['rejected by bob', row({ status: 'rejected', cooldownUntil: later }), { status: 'none', cooldownUntil: later }, { status: 'none', requestId: 'r1' }],
    ['rejected, cooldown over', row({ status: 'rejected', cooldownUntil: now }), { status: 'none' }, { status: 'none' }],
    ['rejected, then reopened', row({ status: 'rejected' }), { status: 'none' }, { status: 'none' }],
  ])('%s', (_name, friendship, ana, bob) => {
    expect(relationshipFor('ana', friendship, now)).toEqual(ana);
    expect(relationshipFor('bob', friendship, now)).toEqual(bob);
  });
});
