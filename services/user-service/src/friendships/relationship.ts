import { FriendshipStatus } from '../common/enums/friendship-status.enum.js';
import type { Friendship } from './entities/friendship.entity.js';

export interface Relationship {
  status: 'none' | 'pending_outgoing' | 'pending_incoming' | 'friends' | 'blocked_by_me';
  /** the pending request to accept, reject or cancel; with "none": a request I rejected, which I can reopen */
  requestId?: string;
  /** with "none": they rejected me, I can ask again from this moment */
  cooldownUntil?: Date;
}

/** how `me` sees the row between two people (null = no row), for the buttons of a profile page */
export function relationshipFor(me: string, row: Friendship | null, now = new Date()): Relationship {
  const sentByMe = row?.requesterId === me;
  switch (row?.status) {
    case FriendshipStatus.Accepted:
      return { status: 'friends' };
    case FriendshipStatus.Pending:
      return { status: sentByMe ? 'pending_outgoing' : 'pending_incoming', requestId: row.id };
    case FriendshipStatus.Blocked:
      // someone who was blocked must not be able to tell
      return { status: row.blockedById === me ? 'blocked_by_me' : 'none' };
    case FriendshipStatus.Rejected:
      if (!row.cooldownUntil || row.cooldownUntil <= now) return { status: 'none' };
      return sentByMe ? { status: 'none', cooldownUntil: row.cooldownUntil } : { status: 'none', requestId: row.id };
    default:
      return { status: 'none' };
  }
}
