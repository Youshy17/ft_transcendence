import {
    Injectable,
    Logger,
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common'

const TIMEOUT_MS = 3000;

/**
 * HTTP calls to competition-service, inside the Docker network (never through nginx).
 * competition-service owns the Team records; we only keep the ids in PlayerProfile.teamIds.
 */
@Injectable()
export class CompetitionClient {
    private readonly logger = new Logger(CompetitionClient.name);
    private readonly baseUrl = (process.env.COMPETITION_SERVICE_URL ?? 'http://competition-service:3003').replace(/\/+$/, '');

    /**
     * Throws 422 unknown_team if any id is not an active team,
     * 503 dependency_unavailable if competition-service can't answer.
     */
    async assertTeamsExist(teamIds: string[]): Promise<void> {
        if (teamIds.length === 0) return;

        const results = await Promise.all(teamIds.map((id) => this.isActiveTeam(id)));
        const unknown = teamIds.filter((_, i) => !results[i]);
        if (unknown.length > 0) {
            throw new UnprocessableEntityException({
                statusCode: 422,
                error: 'unknown_team',
                message: 'These teams do not exist (or were deleted).',
                details: { teamIds: unknown },
            });
        }
    }

    private async isActiveTeam(teamId: string): Promise<boolean> {
        const url = `${this.baseUrl}/internal/teams/${encodeURIComponent(teamId)}`;
        let res: Response;
        try {
            res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        } catch (err) {
            throw this.unavailable(url, (err as Error).message);
        }
        if (res.status === 404) return false;
        if (!res.ok) throw this.unavailable(url, `HTTP ${res.status}`);

        const team = (await res.json().catch(() => null)) as { isActive?: unknown } | null;
        if (!team || typeof team.isActive !== 'boolean') throw this.unavailable(url, 'unexpected response shape');
        return team.isActive;
    }

    private unavailable(url: string, reason: string) {
        this.logger.warn(`GET ${url} failed: ${reason}`);
        return new ServiceUnavailableException({
            statusCode: 503,
            error: 'dependency_unavailable',
            message: 'competition-service is not reachable, try again later.',
            details: { dependency: 'competition-service' },
        });
    }
}
