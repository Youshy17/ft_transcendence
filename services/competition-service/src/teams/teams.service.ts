import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, Repository } from 'typeorm';
import { conflict, forbidden, isUniqueViolation, notFound, unprocessable } from '../common/errors.js';
import { isAdmin } from '../common/roles.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { UsersClient } from '../integrations/users-client.service.js';
import { Tournament, TournamentStatus } from '../tournaments/entities/tournament.entity.js';
import { assertRegistrationOpen, notStarted, registrationIsOpen } from '../tournaments/tournament-rules.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { TeamQueryDto } from './dto/team-query.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamMember } from './entities/team-member.entity.js';
import { RequestStatus, RequestType, TeamRequest } from './entities/team-request.entity.js';
import { rosterOpen, Team, TeamStatus } from './entities/team.entity.js';

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class TeamsService {
  constructor(
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(TeamMember) private readonly members: Repository<TeamMember>,
    private readonly tournaments: TournamentsService,
    private readonly users: UsersClient,
    private readonly dataSource: DataSource,
  ) {}

  // ================= create =================

  /** the caller becomes leader (and first member); inviteUserIds get an invite each */
  async create(tournamentId: string, caller: JwtUser, dto: CreateTeamDto, auth?: string) {
    const t = await this.tournaments.getVisible(tournamentId, caller);
    assertRegistrationOpen(t);
    await this.assertNotInTeam(t.id, caller.sub, 'already_in_team', 'You are already in a team in this tournament.');
    if (!(await this.users.playerExists(caller.sub, auth))) {
      throw unprocessable('player_profile_required', 'Create your player profile first (POST /api/users/players/me).');
    }

    const invitees = (dto.inviteUserIds ?? []).filter((id) => id !== caller.sub);
    if (invitees.length > t.maxPlayersPerTeam - 1) {
      throw unprocessable('too_many_invites', `This tournament allows ${t.maxPlayersPerTeam} players per team (leader included).`, {
        max: t.maxPlayersPerTeam - 1,
        actual: invitees.length,
      });
    }
    await this.assertInviteesValid(t.id, invitees, auth);

    const teamId = await this.dataSource
      .transaction(async (m) => {
        const team = await m.save(
          m.create(Team, {
            tournamentId: t.id,
            name: dto.name,
            shortName: dto.shortName ?? null,
            logoUrl: dto.logoUrl ?? null,
            leaderId: caller.sub,
            captainId: null,
            status: TeamStatus.FORMING,
          }),
        );
        await m.save(m.create(TeamMember, { teamId: team.id, tournamentId: t.id, userId: caller.sub }));
        // the leader now has a team: his other open invites / join requests here are void
        await this.cancelPendingForPlayer(m, t.id, caller.sub);
        if (invitees.length) {
          await m.save(
            invitees.map((userId) =>
              m.create(TeamRequest, {
                type: RequestType.INVITE,
                teamId: team.id,
                tournamentId: t.id,
                userId,
                createdById: caller.sub,
                message: null,
              }),
            ),
          );
        }
        return team.id;
      })
      .catch((err) => {
        throw this.mapUnique(err, dto.name);
      });

    return this.findOne(teamId, caller);
  }

  // ================= read =================

  /** browse a tournament's teams; hasSpace=true -> teams a player can ask to join */
  async list(tournamentId: string, query: TeamQueryDto, caller: JwtUser) {
    const t = await this.tournaments.getVisible(tournamentId, caller);
    const { page, limit, search, status, hasSpace } = query;

    const qb = this.teams.createQueryBuilder('team').where('team.tournamentId = :tid', { tid: t.id });
    if (status) qb.andWhere('team.status = :status', { status });
    if (search?.trim()) qb.andWhere('team.name ILIKE :search', { search: `%${escapeLike(search.trim())}%` });
    if (hasSpace) {
      qb.andWhere('team.status IN (:...open)', { open: [TeamStatus.FORMING, TeamStatus.REJECTED] }).andWhere(
        '(SELECT COUNT(*) FROM team_members m WHERE m.team_id = team.id) < :max',
        { max: t.maxPlayersPerTeam },
      );
    }
    qb.orderBy('team.createdAt', 'ASC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    const counts = await this.memberCounts(items.map((x) => x.id));
    return { items: items.map((x) => this.summary(x, t, counts.get(x.id) ?? 0)), total, page, limit };
  }

  /** every team I'm in (as leader or member), across all tournaments */
  async findMine(caller: JwtUser) {
    const rows = await this.members.find({
      where: { userId: caller.sub },
      relations: { team: { tournament: true } },
    });
    const live = rows.filter((r) => r.team && r.team.tournament);
    const counts = await this.memberCounts(live.map((r) => r.teamId));
    return live
      .map((r) => ({
        ...this.summary(r.team, r.team.tournament, counts.get(r.teamId) ?? 0),
        myRole: r.team.leaderId === caller.sub ? 'leader' : 'member',
        tournament: this.tournamentSummary(r.team.tournament),
      }))
      .sort((a, b) => +a.tournament.startDate - +b.tournament.startDate);
  }

  async findOne(id: string, caller: JwtUser) {
    const team = await this.getTeam(id);
    const t = await this.tournaments.getVisible(team.tournamentId, caller);
    const members = await this.members.find({ where: { teamId: id }, order: { joinedAt: 'ASC' } });
    return {
      ...this.summary(team, t, members.length),
      members: members.map((m) => ({
        userId: m.userId,
        isLeader: m.userId === team.leaderId,
        isCaptain: m.userId === team.captainId,
        joinedAt: m.joinedAt,
      })),
      tournament: this.tournamentSummary(t),
    };
  }

  // ================= leader actions =================

  async update(id: string, caller: JwtUser, dto: UpdateTeamDto) {
    const team = await this.getTeam(id);
    this.assertLeader(team, caller, true);
    const t = await this.tournaments.getVisible(team.tournamentId, caller);
    if (t.status === TournamentStatus.COMPLETED || t.status === TournamentStatus.CANCELLED) {
      throw conflict('tournament_locked', `The tournament is ${t.status}.`, { status: t.status });
    }

    const identityChange = dto.name !== undefined || dto.shortName !== undefined || dto.logoUrl !== undefined;
    if (identityChange && !rosterOpen(team) && !isAdmin(caller)) {
      throw conflict('team_locked', 'Name, short name and logo can only change while the team is forming. Withdraw it first.', {
        status: team.status,
      });
    }
    if (dto.name !== undefined) team.name = dto.name;
    if (dto.shortName !== undefined) team.shortName = dto.shortName;
    if (dto.logoUrl !== undefined) team.logoUrl = dto.logoUrl;

    if (dto.captainId === null) {
      team.captainId = null;
    } else if (dto.captainId !== undefined && dto.captainId !== team.captainId) {
      const isMember = await this.members.exists({ where: { teamId: team.id, userId: dto.captainId } });
      if (!isMember) {
        throw unprocessable('captain_not_member', 'The captain must be a member of this team.', { captainId: dto.captainId });
      }
      team.captainId = dto.captainId;
    }

    await this.teams.save(team).catch((err) => {
      throw this.mapUnique(err, team.name);
    });
    return this.findOne(id, caller);
  }

  /** disband: frees every member, cancels open requests; allowed until the tournament starts */
  async disband(id: string, caller: JwtUser): Promise<void> {
    const team = await this.getTeam(id);
    this.assertLeader(team, caller, true);
    const t = await this.tournaments.getVisible(team.tournamentId, caller);
    if (!notStarted(t)) {
      throw conflict('tournament_started', 'A team cannot be disbanded once the tournament has started.', { status: t.status });
    }
    await this.dataSource.transaction(async (m) => {
      await this.cancelPendingForTeam(m, team.id, caller.sub);
      await m.delete(TeamMember, { teamId: team.id });
      await m.softDelete(Team, { id: team.id });
    });
  }

  /** forming|rejected -> pending: the admin reviews it; the roster locks */
  async submit(id: string, caller: JwtUser) {
    await this.dataSource.transaction(async (m) => {
      const team = await this.lockTeam(m, id);
      this.assertLeader(team, caller, false);
      if (!rosterOpen(team)) {
        throw conflict('team_not_forming', `The team is already ${team.status}.`, { status: team.status });
      }
      const t = await m.findOneOrFail(Tournament, { where: { id: team.tournamentId } });
      assertRegistrationOpen(t);

      const count = await m.count(TeamMember, { where: { teamId: team.id } });
      if (count < t.minPlayersPerTeam) {
        throw unprocessable('roster_too_small', `This tournament needs at least ${t.minPlayersPerTeam} players per team.`, {
          required: t.minPlayersPerTeam,
          actual: count,
        });
      }
      if (count > t.maxPlayersPerTeam) {
        throw unprocessable('roster_too_large', `This tournament allows at most ${t.maxPlayersPerTeam} players per team.`, {
          required: t.maxPlayersPerTeam,
          actual: count,
        });
      }

      Object.assign(team, {
        status: TeamStatus.PENDING,
        submittedAt: new Date(),
        reviewedAt: null,
        reviewedById: null,
        rejectionReason: null,
      });
      await m.save(team);
      // roster is locked now: open invites / join requests can no longer be accepted
      await this.cancelPendingForTeam(m, team.id, caller.sub);
    });
    return this.findOne(id, caller);
  }

  /** pending|approved -> forming, before the tournament starts */
  async withdraw(id: string, caller: JwtUser) {
    await this.dataSource.transaction(async (m) => {
      const team = await this.lockTeam(m, id);
      this.assertLeader(team, caller, false);
      if (team.status !== TeamStatus.PENDING && team.status !== TeamStatus.APPROVED) {
        throw conflict('team_not_submitted', 'Only a pending or approved team can be withdrawn.', { status: team.status });
      }
      const t = await m.findOneOrFail(Tournament, { where: { id: team.tournamentId } });
      if (!notStarted(t)) {
        throw conflict('tournament_started', 'The tournament has already started.', { status: t.status });
      }
      Object.assign(team, { status: TeamStatus.FORMING, submittedAt: null, reviewedAt: null, reviewedById: null });
      await m.save(team);
    });
    return this.findOne(id, caller);
  }

  // ================= admin review =================

  async approve(id: string, admin: JwtUser) {
    const { tournamentId } = await this.getTeam(id);
    await this.dataSource.transaction(async (m) => {
      // lock order everywhere: tournament, then team
      const t = await this.tournaments.getForUpdate(m, tournamentId);
      const team = await this.lockTeam(m, id);
      if (team.status !== TeamStatus.PENDING) {
        throw conflict('team_not_pending', `Only a pending team can be approved (this one is ${team.status}).`, {
          status: team.status,
        });
      }
      if (t.status !== TournamentStatus.REGISTRATION_OPEN && t.status !== TournamentStatus.REGISTRATION_CLOSED) {
        throw conflict('tournament_locked', `The tournament is ${t.status}.`, { status: t.status });
      }
      const approved = await m.count(Team, { where: { tournamentId, status: TeamStatus.APPROVED } });
      if (approved >= t.maxTeams) {
        throw conflict('tournament_full', `The tournament already has ${t.maxTeams} approved teams.`, { maxTeams: t.maxTeams });
      }
      Object.assign(team, { status: TeamStatus.APPROVED, reviewedAt: new Date(), reviewedById: admin.sub, rejectionReason: null });
      await m.save(team);
    });
    return this.findOne(id, admin);
  }

  /** pending (or approved, before the start) -> rejected; the leader can fix and resubmit */
  async reject(id: string, admin: JwtUser, reason?: string) {
    await this.dataSource.transaction(async (m) => {
      const team = await this.lockTeam(m, id);
      if (team.status !== TeamStatus.PENDING && team.status !== TeamStatus.APPROVED) {
        throw conflict('team_not_submitted', `Only a pending or approved team can be rejected (this one is ${team.status}).`, {
          status: team.status,
        });
      }
      const t = await m.findOneOrFail(Tournament, { where: { id: team.tournamentId } });
      if (!notStarted(t)) {
        throw conflict('tournament_started', 'The tournament has already started.', { status: t.status });
      }
      Object.assign(team, {
        status: TeamStatus.REJECTED,
        reviewedAt: new Date(),
        reviewedById: admin.sub,
        rejectionReason: reason?.trim() || null,
      });
      await m.save(team);
    });
    return this.findOne(id, admin);
  }

  // ================= members =================

  /** the leader removes someone, or a member leaves on their own */
  async removeMember(teamId: string, userId: string, caller: JwtUser): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const team = await this.lockTeam(m, teamId);
      if (caller.sub !== userId) this.assertLeader(team, caller, true);
      if (userId === team.leaderId) {
        throw conflict('leader_cannot_leave', 'The leader cannot leave the team. Disband it instead.');
      }
      if (!rosterOpen(team)) {
        throw conflict('roster_locked', `The roster is locked while the team is ${team.status}. Withdraw it first.`, {
          status: team.status,
        });
      }
      const res = await m.delete(TeamMember, { teamId, userId });
      if (!res.affected) throw notFound('member_not_found', 'This player is not in the team.', { userId });
      if (team.captainId === userId) {
        team.captainId = null;
        await m.save(team);
      }
    });
  }

  // ================= shared with RequestsService =================

  async getTeam(id: string): Promise<Team> {
    const team = await this.teams.findOne({ where: { id } });
    if (!team) throw notFound('team_not_found', 'Team not found.', { teamId: id });
    return team;
  }

  async lockTeam(m: EntityManager, id: string): Promise<Team> {
    const team = await m.findOne(Team, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!team) throw notFound('team_not_found', 'Team not found.', { teamId: id });
    return team;
  }

  assertLeader(team: Team, caller: JwtUser, adminAllowed: boolean): void {
    if (team.leaderId === caller.sub) return;
    if (adminAllowed && isAdmin(caller)) return;
    throw forbidden('not_team_leader', 'Only the team leader can do this.');
  }

  /** roster open + registration open: the team can take new members */
  assertCanGrow(team: Team, t: Tournament): void {
    if (!rosterOpen(team)) {
      throw conflict('roster_locked', `The roster is locked while the team is ${team.status}.`, { status: team.status });
    }
    assertRegistrationOpen(t);
  }

  async assertNotFull(m: EntityManager | null, team: Team, t: Tournament): Promise<void> {
    const repo = m ? m.getRepository(TeamMember) : this.members;
    const count = await repo.count({ where: { teamId: team.id } });
    if (count >= t.maxPlayersPerTeam) {
      throw conflict('team_full', `The team already has ${t.maxPlayersPerTeam} players.`, { max: t.maxPlayersPerTeam });
    }
  }

  async assertNotInTeam(tournamentId: string, userId: string, code: string, message: string): Promise<void> {
    const row = await this.members.findOne({ where: { tournamentId, userId }, select: { teamId: true } });
    if (row) throw conflict(code, message, { userId, teamId: row.teamId });
  }

  async cancelPendingForPlayer(m: EntityManager, tournamentId: string, userId: string, exceptId?: string) {
    await m.update(
      TeamRequest,
      { tournamentId, userId, status: RequestStatus.PENDING, ...(exceptId && { id: Not(exceptId) }) },
      { status: RequestStatus.CANCELLED, respondedAt: new Date() },
    );
  }

  async cancelPendingForTeam(m: EntityManager, teamId: string, byUserId: string) {
    await m.update(
      TeamRequest,
      { teamId, status: RequestStatus.PENDING },
      { status: RequestStatus.CANCELLED, respondedAt: new Date(), respondedById: byUserId },
    );
  }

  mapUnique(err: unknown, name?: string): unknown {
    if (isUniqueViolation(err, 'UQ_tournament_teams_name')) {
      return conflict('team_name_taken', `A team named "${name}" already exists in this tournament.`, { name });
    }
    if (isUniqueViolation(err, 'UQ_team_members_tournament_user')) {
      return conflict('already_in_team', 'This player is already in a team in this tournament.');
    }
    if (isUniqueViolation(err, 'UQ_team_requests_pending')) {
      return conflict('request_exists', 'There is already an open invite or join request between this team and player.');
    }
    return err;
  }

  // ================= internal (other services) =================

  async findInternal(id: string) {
    const team = await this.teams.findOne({ where: { id }, withDeleted: true });
    if (!team) return null;
    return {
      id: team.id,
      name: team.name,
      tournamentId: team.tournamentId,
      leaderId: team.leaderId,
      ownerId: team.leaderId, // kept for the current user-service check
      status: team.status,
      isActive: !team.deletedAt,
    };
  }

  async memberIds(teamId: string): Promise<string[]> {
    const rows = await this.members.find({ where: { teamId }, select: { userId: true }, order: { joinedAt: 'ASC' } });
    return rows.map((r) => r.userId);
  }

  // ================= helpers =================

  private async assertInviteesValid(tournamentId: string, invitees: string[], auth?: string) {
    if (!invitees.length) return;
    const exists = await Promise.all(invitees.map((id) => this.users.playerExists(id, auth)));
    const unknown = invitees.filter((_, i) => !exists[i]);
    if (unknown.length) {
      throw unprocessable('unknown_players', 'These players do not exist (no player profile).', { userIds: unknown });
    }
    const taken = await this.members.find({ where: { tournamentId, userId: In(invitees) }, select: { userId: true } });
    if (taken.length) {
      throw conflict('players_already_in_team', 'These players are already in a team in this tournament.', {
        userIds: taken.map((x) => x.userId),
      });
    }
  }

  private async memberCounts(teamIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!teamIds.length) return map;
    const rows: { teamId: string; count: string }[] = await this.members
      .createQueryBuilder('m')
      .select('m.teamId', 'teamId')
      .addSelect('COUNT(*)', 'count')
      .where({ teamId: In(teamIds) })
      .groupBy('m.teamId')
      .getRawMany();
    for (const r of rows) map.set(r.teamId, Number(r.count));
    return map;
  }

  private summary(team: Team, t: Tournament, memberCount: number) {
    const isFull = memberCount >= t.maxPlayersPerTeam;
    return {
      id: team.id,
      tournamentId: team.tournamentId,
      name: team.name,
      shortName: team.shortName,
      logoUrl: team.logoUrl,
      leaderId: team.leaderId,
      captainId: team.captainId,
      status: team.status,
      memberCount,
      minPlayers: t.minPlayersPerTeam,
      maxPlayers: t.maxPlayersPerTeam,
      isFull,
      // a player could send a join request right now
      acceptsPlayers: rosterOpen(team) && !isFull && registrationIsOpen(t),
      submittedAt: team.submittedAt,
      reviewedAt: team.reviewedAt,
      rejectionReason: team.rejectionReason,
      createdAt: team.createdAt,
      updatedAt: team.updatedAt,
    };
  }

  private tournamentSummary(t: Tournament) {
    return {
      id: t.id,
      name: t.name,
      format: t.format,
      status: t.status,
      startDate: t.startDate,
      registrationDeadline: t.registrationDeadline,
      registrationOpen: registrationIsOpen(t),
    };
  }
}
