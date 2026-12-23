import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, Repository } from 'typeorm';
import { conflict, forbidden, notFound, unprocessable } from '../common/errors.js';
import { isAdmin } from '../common/roles.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { UsersClient } from '../integrations/users-client.service.js';
import type { Emit } from '../messaging/events.service.js';
import { Tournament } from '../tournaments/entities/tournament.entity.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { CreateInviteDto } from './dto/create-invite.dto.js';
import { CreateJoinRequestDto } from './dto/create-join-request.dto.js';
import { RequestQueryDto } from './dto/request-query.dto.js';
import { TeamMember } from './entities/team-member.entity.js';
import { RequestStatus, RequestType, TeamRequest } from './entities/team-request.entity.js';
import { Team } from './entities/team.entity.js';
import { assertGenderFits } from './gender-rule.js';
import { cancelPendingRequests, emitRequestAnswered, emitRequestCreated } from './pending-requests.js';
import { TeamsService } from './teams.service.js';

/**
 *            who sends     who accepts / rejects     who cancels
 *  invite    leader        the invited player        leader (or admin)
 *  join      player        leader (or admin)         the player
 */
@Injectable()
export class RequestsService {
  constructor(
    @InjectRepository(TeamRequest) private readonly requests: Repository<TeamRequest>,
    private readonly teamsService: TeamsService,
    private readonly tournaments: TournamentsService,
    private readonly users: UsersClient,
    private readonly dataSource: DataSource,
  ) {}

  // ================= send =================

  async invite(teamId: string, caller: JwtUser, dto: CreateInviteDto) {
    return this.send(teamId, caller, RequestType.INVITE, dto.userId, dto.message);
  }

  async requestToJoin(teamId: string, caller: JwtUser, dto: CreateJoinRequestDto) {
    return this.send(teamId, caller, RequestType.JOIN, caller.sub, dto.message);
  }

  private async send(teamId: string, caller: JwtUser, type: RequestType, userId: string, message?: string) {
    const invite = type === RequestType.INVITE;
    const check = async (m: EntityManager, t: Tournament, team: Team) => {
      if (invite) this.teamsService.assertLeader(team, caller, false);
      await this.teamsService.assertCanGrow(m, t, team);
      if (invite) {
        await this.teamsService.assertNotInTeam(m, t.id, userId, 'player_already_in_team', 'This player is already in a team in this tournament.');
      } else {
        await this.teamsService.assertNotInTeam(m, t.id, userId, 'already_in_team', 'You are already in a team in this tournament.');
      }
      await this.teamsService.assertNotModerators(m, t.id, [userId]);
      const open = await m.findOne(TeamRequest, { where: { teamId: team.id, userId, status: RequestStatus.PENDING } });
      if (open) {
        throw conflict('request_exists', 'There is already an open invite or join request between this team and player.', {
          requestId: open.id,
          type: open.type,
        });
      }
    };

    // first pass without the lock, so user-service is only called for a request that can work
    // (registration is open, so the tournament's gender can no longer change; accepting does not check again)
    const team = await this.teamsService.getTeam(teamId);
    const tournament = await this.tournaments.getVisible(team.tournamentId, caller);
    await check(this.dataSource.manager, tournament, team);
    const player = await this.users.findPlayer(userId);
    if (!player) {
      throw invite
        ? notFound('player_not_found', 'No player with this id (they need a player profile).', { userId })
        : unprocessable('player_profile_required', 'Create your player profile first (POST /api/users/players/me).');
    }
    assertGenderFits(tournament, userId, player.gender, !invite);

    return this.teamsService
      .lockedTeam(teamId, async (m, t, team, emit) => {
        await check(m, t, team);
        const req = await m.save(
          m.create(TeamRequest, {
            type,
            teamId: team.id,
            tournamentId: t.id,
            userId,
            createdById: caller.sub,
            message: message?.trim() || null,
          }),
        );
        emitRequestCreated(emit, req, team.leaderId);
        return this.toResponse(req, team);
      })
      .catch((err) => {
        throw this.teamsService.mapUnique(err);
      });
  }

  // ================= read =================

  /** the leader (or an admin) sees the team's invites and join requests */
  async listForTeam(teamId: string, caller: JwtUser, q: RequestQueryDto) {
    const team = await this.teamsService.getTeam(teamId);
    this.teamsService.assertLeader(team, caller, true);
    const rows = await this.requests.find({
      where: this.filters({ teamId }, q),
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => this.toResponse(r, team));
  }

  /** my invites (received) and my join requests (sent), across all tournaments */
  async listMine(caller: JwtUser, q: RequestQueryDto) {
    const rows = await this.requests.find({
      where: this.filters({ userId: caller.sub }, q),
      relations: { team: { tournament: true } },
      withDeleted: true, // show requests of disbanded teams too (they are cancelled)
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => this.toResponse(r, r.team, r.team?.tournament));
  }

  // ================= answer =================

  async accept(id: string, caller: JwtUser) {
    await this.lockedPending(id, async (m, t, team, req, emit) => {
      this.assertCanAnswer(req, team, caller);
      await this.teamsService.assertCanGrow(m, t, team);
      await m.save(m.create(TeamMember, { teamId: team.id, tournamentId: t.id, userId: req.userId }));
      await this.close(m, emit, team, req, RequestStatus.ACCEPTED, caller);
      emit('competition.team_member_joined', {
        actorId: caller.sub,
        notify: [req.userId, team.leaderId],
        data: { teamId: team.id, tournamentId: t.id, userId: req.userId },
      });
      // the player now has a team here: every other open request of theirs in this tournament is void
      await cancelPendingRequests(m, emit, { tournamentId: t.id, userId: req.userId }, caller.sub);
    });
    return this.getOne(id);
  }

  async reject(id: string, caller: JwtUser) {
    await this.lockedPending(id, async (m, _t, team, req, emit) => {
      this.assertCanAnswer(req, team, caller);
      await this.close(m, emit, team, req, RequestStatus.REJECTED, caller);
    });
    return this.getOne(id);
  }

  async cancel(id: string, caller: JwtUser) {
    await this.lockedPending(id, async (m, _t, team, req, emit) => {
      const allowed =
        req.type === RequestType.INVITE ? team.leaderId === caller.sub || isAdmin(caller) : req.userId === caller.sub;
      if (!allowed) {
        throw forbidden(
          'not_allowed',
          req.type === RequestType.INVITE
            ? 'Only the team leader can cancel an invite.'
            : 'Only the player who sent it can cancel a join request.',
        );
      }
      await this.close(m, emit, team, req, RequestStatus.CANCELLED, caller);
    });
    return this.getOne(id);
  }

  // ================= helpers =================

  /** tournament locked, then the request is read again: only one answer can win */
  private async lockedPending(
    id: string,
    fn: (m: EntityManager, t: Tournament, team: Team, req: TeamRequest, emit: Emit) => Promise<void>,
  ): Promise<void> {
    const { tournamentId } = await this.find(this.dataSource.manager, id);
    await this.tournaments
      .locked(tournamentId, async (m, t, emit) => {
        const req = await this.find(m, id);
        if (req.status !== RequestStatus.PENDING) {
          throw conflict('request_not_pending', `This request is already ${req.status}.`, { status: req.status });
        }
        await fn(m, t, await this.teamsService.getTeam(req.teamId, m), req, emit);
      })
      .catch((err) => {
        throw this.teamsService.mapUnique(err);
      });
  }

  private async find(m: EntityManager, id: string): Promise<TeamRequest> {
    const req = await m.findOne(TeamRequest, { where: { id } });
    if (!req) throw notFound('request_not_found', 'Request not found.', { requestId: id });
    return req;
  }

  private async close(
    m: EntityManager,
    emit: Emit,
    team: Team,
    req: TeamRequest,
    status: RequestStatus,
    caller: JwtUser,
  ): Promise<void> {
    Object.assign(req, { status, respondedById: caller.sub, respondedAt: new Date() });
    await m.save(req);
    emitRequestAnswered(emit, req, team.leaderId);
  }

  /** invite -> the invited player answers; join -> the leader (or an admin) answers */
  private assertCanAnswer(req: TeamRequest, team: Team, caller: JwtUser): void {
    if (req.type === RequestType.INVITE && req.userId !== caller.sub) {
      throw forbidden('not_allowed', 'Only the invited player can answer this invite.');
    }
    if (req.type === RequestType.JOIN && team.leaderId !== caller.sub && !isAdmin(caller)) {
      throw forbidden('not_allowed', 'Only the team leader can answer a join request.');
    }
  }

  private async getOne(id: string) {
    const req = await this.requests.findOneOrFail({
      where: { id },
      relations: { team: { tournament: true } },
      withDeleted: true,
    });
    return this.toResponse(req, req.team, req.team?.tournament);
  }

  private filters(base: FindOptionsWhere<TeamRequest>, q: RequestQueryDto): FindOptionsWhere<TeamRequest> {
    return { ...base, ...(q.status && { status: q.status }), ...(q.type && { type: q.type }) };
  }

  private toResponse(r: TeamRequest, team?: Team, t?: Tournament) {
    return {
      id: r.id,
      type: r.type,
      status: r.status,
      teamId: r.teamId,
      tournamentId: r.tournamentId,
      userId: r.userId,
      message: r.message,
      createdById: r.createdById,
      respondedById: r.respondedById,
      respondedAt: r.respondedAt,
      createdAt: r.createdAt,
      team: team ? { id: team.id, name: team.name, status: team.status, leaderId: team.leaderId } : undefined,
      tournament: t ? { id: t.id, name: t.name, status: t.status } : undefined,
    };
  }
}
