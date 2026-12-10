import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, Repository } from 'typeorm';
import { conflict, forbidden, notFound, unprocessable } from '../common/errors.js';
import { isAdmin } from '../common/roles.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { UsersClient } from '../integrations/users-client.service.js';
import { Tournament } from '../tournaments/entities/tournament.entity.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { CreateInviteDto } from './dto/create-invite.dto.js';
import { CreateJoinRequestDto } from './dto/create-join-request.dto.js';
import { RequestQueryDto } from './dto/request-query.dto.js';
import { TeamMember } from './entities/team-member.entity.js';
import { RequestStatus, RequestType, TeamRequest } from './entities/team-request.entity.js';
import { Team } from './entities/team.entity.js';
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

  async invite(teamId: string, caller: JwtUser, dto: CreateInviteDto, auth?: string) {
    const team = await this.teamsService.getTeam(teamId);
    this.teamsService.assertLeader(team, caller, false);
    const t = await this.tournaments.getVisible(team.tournamentId, caller);
    this.teamsService.assertCanGrow(team, t);
    await this.teamsService.assertNotFull(null, team, t);
    await this.teamsService.assertNotInTeam(t.id, dto.userId, 'player_already_in_team', 'This player is already in a team in this tournament.');
    if (!(await this.users.playerExists(dto.userId, auth))) {
      throw notFound('player_not_found', 'No player with this id (they need a player profile).', { userId: dto.userId });
    }
    return this.save(team, {
      type: RequestType.INVITE,
      userId: dto.userId,
      createdById: caller.sub,
      message: dto.message?.trim() || null,
    });
  }

  async requestToJoin(teamId: string, caller: JwtUser, dto: CreateJoinRequestDto, auth?: string) {
    const team = await this.teamsService.getTeam(teamId);
    const t = await this.tournaments.getVisible(team.tournamentId, caller);
    this.teamsService.assertCanGrow(team, t);
    await this.teamsService.assertNotFull(null, team, t);
    await this.teamsService.assertNotInTeam(t.id, caller.sub, 'already_in_team', 'You are already in a team in this tournament.');
    if (!(await this.users.playerExists(caller.sub, auth))) {
      throw unprocessable('player_profile_required', 'Create your player profile first (POST /api/users/players/me).');
    }
    return this.save(team, {
      type: RequestType.JOIN,
      userId: caller.sub,
      createdById: caller.sub,
      message: dto.message?.trim() || null,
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
    await this.dataSource
      .transaction(async (m) => {
        const req = await this.lockPending(m, id);
        const team = await this.teamsService.lockTeam(m, req.teamId);
        this.assertCanAnswer(req, team, caller);

        const t = await m.findOneOrFail(Tournament, { where: { id: req.tournamentId } });
        this.teamsService.assertCanGrow(team, t);
        await this.teamsService.assertNotFull(m, team, t);

        await m.save(m.create(TeamMember, { teamId: team.id, tournamentId: t.id, userId: req.userId }));
        Object.assign(req, { status: RequestStatus.ACCEPTED, respondedById: caller.sub, respondedAt: new Date() });
        await m.save(req);
        // the player now has a team here: every other open request of theirs in this tournament is void
        await this.teamsService.cancelPendingForPlayer(m, t.id, req.userId, req.id);
      })
      .catch((err) => {
        throw this.teamsService.mapUnique(err);
      });
    return this.getOne(id);
  }

  async reject(id: string, caller: JwtUser) {
    await this.dataSource.transaction(async (m) => {
      const req = await this.lockPending(m, id);
      const team = await this.teamsService.lockTeam(m, req.teamId);
      this.assertCanAnswer(req, team, caller);
      Object.assign(req, { status: RequestStatus.REJECTED, respondedById: caller.sub, respondedAt: new Date() });
      await m.save(req);
    });
    return this.getOne(id);
  }

  async cancel(id: string, caller: JwtUser) {
    await this.dataSource.transaction(async (m) => {
      const req = await this.lockPending(m, id);
      const team = await this.teamsService.lockTeam(m, req.teamId);
      const allowed =
        req.type === RequestType.INVITE
          ? team.leaderId === caller.sub || isAdmin(caller)
          : req.userId === caller.sub;
      if (!allowed) {
        throw forbidden('not_allowed', req.type === RequestType.INVITE
          ? 'Only the team leader can cancel an invite.'
          : 'Only the player who sent it can cancel a join request.');
      }
      Object.assign(req, { status: RequestStatus.CANCELLED, respondedById: caller.sub, respondedAt: new Date() });
      await m.save(req);
    });
    return this.getOne(id);
  }

  // ================= helpers =================

  private async save(team: Team, data: Pick<TeamRequest, 'type' | 'userId' | 'createdById' | 'message'>) {
    try {
      const req = await this.requests.save(
        this.requests.create({ ...data, teamId: team.id, tournamentId: team.tournamentId }),
      );
      return this.toResponse(req, team);
    } catch (err) {
      const mapped = this.teamsService.mapUnique(err);
      if (mapped !== err) {
        const open = await this.requests.findOne({
          where: { teamId: team.id, userId: data.userId, status: RequestStatus.PENDING },
        });
        throw conflict('request_exists', 'There is already an open invite or join request between this team and player.', {
          requestId: open?.id,
          type: open?.type,
        });
      }
      throw err;
    }
  }

  private async lockPending(m: EntityManager, id: string): Promise<TeamRequest> {
    const req = await m.findOne(TeamRequest, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!req) throw notFound('request_not_found', 'Request not found.', { requestId: id });
    if (req.status !== RequestStatus.PENDING) {
      throw conflict('request_not_pending', `This request is already ${req.status}.`, { status: req.status });
    }
    return req;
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
