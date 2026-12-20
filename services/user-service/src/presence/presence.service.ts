import { Injectable } from '@nestjs/common';

/** a user stays online this long after their last call to user-service (the app sends one every 30 s) */
export const ONLINE_FOR_MS = 90_000;

/**
 * Who is online, kept in memory: the time of each user's last call.
 * Enough while one copy of user-service runs. After a restart, people show as offline until their next call.
 */
@Injectable()
export class PresenceService {
  private readonly lastSeen = new Map<string, number>();
  private lastCleanup = Date.now();

  /** this user just called user-service */
  seen(userId: string): void {
    const now = Date.now();
    this.lastSeen.set(userId, now);
    if (now - this.lastCleanup >= ONLINE_FOR_MS) this.forgetOld(now);
  }

  /** at logout: offline now, not after ONLINE_FOR_MS */
  leave(userId: string): void {
    this.lastSeen.delete(userId);
  }

  /** the ones among these users who are online */
  onlineAmong(userIds: string[]): Set<string> {
    const since = Date.now() - ONLINE_FOR_MS;
    return new Set(userIds.filter((id) => (this.lastSeen.get(id) ?? -Infinity) > since));
  }

  /** keeps only the people seen recently, so the map does not grow forever */
  private forgetOld(now: number): void {
    for (const [id, at] of this.lastSeen) if (at <= now - ONLINE_FOR_MS) this.lastSeen.delete(id);
    this.lastCleanup = now;
  }
}
