import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { errorBody } from '../common/errors.js';

const TIMEOUT_MS = 3000;

export type PlayerGender = 'male' | 'female';

/** what this service needs of a player profile */
export interface PlayerInfo {
  gender: PlayerGender | null; // null: a profile made before the field existed
}

/**
 * HTTP calls to user-service, inside the Docker network (never through Caddy).
 * Any failure (down, timeout, odd answer) becomes 503 dependency_unavailable.
 */
@Injectable()
export class UsersClient {
  private readonly logger = new Logger(UsersClient.name);
  private readonly baseUrl = (process.env.USER_SERVICE_URL ?? 'http://user-service:3002').replace(/\/+$/, '');
  private readonly prefix = process.env.USER_SERVICE_PREFIX ?? '/api/users';

  /** the user's active player profile, or null when they have none */
  async findPlayer(userId: string): Promise<PlayerInfo | null> {
    const url = `${this.baseUrl}/internal/players/${encodeURIComponent(userId)}`;
    const res = await this.get(url);
    if (!res) return null;
    const player = (await res.json().catch(() => null)) as Partial<PlayerInfo> | null;
    if (!player) throw this.unavailable(url, 'the answer is not JSON');
    return { gender: player.gender ?? null };
  }

  /** does this user have an active profile (player or not)? A public route: guests may read profiles. */
  async userExists(userId: string): Promise<boolean> {
    return (await this.get(`${this.baseUrl}${this.prefix}/${encodeURIComponent(userId)}`)) !== null;
  }

  /** the answer, or null for 404 */
  private async get(url: string): Promise<Response | null> {
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      throw this.unavailable(url, (err as Error).message);
    }
    if (res.status === 404) return null;
    if (!res.ok) throw this.unavailable(url, `HTTP ${res.status}`);
    return res;
  }

  private unavailable(url: string, reason: string) {
    this.logger.warn(`GET ${url} failed: ${reason}`);
    return new ServiceUnavailableException(
      errorBody(503, 'dependency_unavailable', 'user-service is not reachable, try again later.', {
        dependency: 'user-service',
      }),
    );
  }
}
