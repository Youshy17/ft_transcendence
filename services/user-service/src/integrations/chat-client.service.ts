import { Injectable, Logger } from '@nestjs/common';

const TIMEOUT_MS = 3000;

/** HTTP calls to chat-service, inside the Docker network (never through Caddy) */
@Injectable()
export class ChatClient {
  private readonly logger = new Logger(ChatClient.name);
  private readonly baseUrl = (process.env.CHAT_SERVICE_URL ?? 'http://chat-service:3006').replace(/\/+$/, '');
  private failing = false;

  /**
   * Which of these users are online: GET /internal/presence -> { online: { "<id>": true } }.
   * null when chat-service does not answer: a friends list without the dots is better than no list.
   */
  async online(userIds: string[]): Promise<Set<string> | null> {
    if (userIds.length === 0) return new Set();
    try {
      const res = await fetch(`${this.baseUrl}/internal/presence?userIds=${userIds.join(',')}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { online } = await res.json();
      if (!online || typeof online !== 'object') throw new Error('unexpected answer');
      this.failing = false;
      return new Set(userIds.filter((id) => online[id] === true));
    } catch (err) {
      // one line per outage, not one per friends list
      if (!this.failing) this.logger.warn(`presence not available: ${(err as Error).message}`);
      this.failing = true;
      return null;
    }
  }
}
