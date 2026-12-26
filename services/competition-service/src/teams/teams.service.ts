import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { conflict, forbidden, isUniqueViolation, notFound, unprocessable } from '../common/errors.js';
import { assertCanManage, canManage, isAdmin } from '../common/roles.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { ImagesService } from '../images/images.service.js';
import { UsersClient } from '../integrations/users-client.service.js';
import type { Emit } from '../messaging/events.service.js';
import { TournamentModerator } from '../moderators/entities/tournament-moderator.entity.js';
import { Tournament, TournamentStatus } from '../tournaments/entities/tournament.entity.js';
import { assertRegistrationOpen, notStarted, registrationIsOpen } from '../tournaments/tournament-rules.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { TeamQueryDto } from './dto/team-query.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamMember } from './entities/team-member.entity.js';
import { RequestType, TeamRequest } from './entities/team-request.entity.js';
import { assertGenderFits } from './gender-rule.js';
import { cancelPendingRequests, emitRequestCreated } from './pending-requests.js';
import { memberIds } from './team-members.js';
import { rosterOpen, Team, TeamStatus } from './entities/team.entity.js';

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class TeamsService {
  constructor(
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(TeamMember) private readonly members: Repository<TeamMember>,
    private readonly tournaments: TournamentsService,
    private readonly users: UsersClient,
    private readonly images: ImagesService,
    private readonly dataSource: DataSource,
  ) {}

  // ================= create =================

  /** the caller becomes leader (and first member); inviteUserIds get an invite each */
  async create(tournamentId: string, caller: JwtUser, dto: CreateTeamDto) {
    const invitees = (dto.inviteUserIds ?? []).filter((id) => id !== caller.sub);
    const check = async (m: EntityManager, t: Tournament) => {
      assertRegistrationOpen(t);
      await this.assertNotInTeam(m, t.id, caller.sub, 'already_in_team', 'You are already in a team in this tournament.');
      if (invitees.length > t.maxPlayersPerTeam - 1) {
        throw unprocessable('too_many_invites', `This tournament allows ${t.maxPlayersPerTeam} players per team (leader included).`, {
          max: t.maxPlayersPerTeam - 1,
          actual: invitees.length,
        });
      }
      await this.assertInviteesFree(m, t.id, invitees);
      await this.assertNotModerators(m, t.id, [caller.sub, ...invitees]);
    };

    // first pass without the lock, so user-service is only called when the request can succeed
    // (registration is open, so the tournament's gender can't change any more)
    const tournament = await this.tournaments.getVisible(tournamentId, caller);
    await check(this.dataSource.manager, tournament);
    const leader = await this.users.findPlayer(caller.sub);
    if (!leader) {
      throw unprocessable('player_profile_required', 'Create your player profile first (POST /api/users/players/me).');
    }
    assertGenderFits(tournament, caller.sub, leader.gender, true);
    await this.assertInviteesFit(tournament, invitees);

    const teamId = await this.tournaments
      .locked(tournamentId, async (m, t, emit) => {
        await check(m, t);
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
        // the leader now has a team: their other open invites / join requests here are void
        await cancelPendingRequests(m, emit, { tournamentId: t.id, userId: caller.sub }, caller.sub);
        const invites = await m.save(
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
        emit('competition.team_created', {
          actorId: caller.sub,
          notify: [team.leaderId],
          data: { teamId: team.id, tournamentId: t.id, name: team.name, leaderId: team.leaderId },
        });
        for (const invite of invites) emitRequestCreated(emit, invite, team.leaderId);
        return team.id;
      })
      .catch((err) => {
        throw this.mapUnique(err, dto.name);
      });

    return this.findOne(teamId, caller);
  }

  // ================= read =================

  /** browse a tournament's teams; hasSpace=true -> teams a player can ask to join */
  async list(tournamentId: string, query: TeamQueryDto, caller?: JwtUser) {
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
    const mine = caller && (await this.members.findOne({ where: { tournamentId: t.id, userId: caller.sub } }));
    return {
      items: items.map((x) => this.summary(x, t, counts.get(x.id) ?? 0, canManage(t, caller) || mine?.teamId === x.id)),
      total,
      page,
      limit,
    };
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
        ...this.summary(r.team, r.team.tournament, counts.get(r.teamId) ?? 0, true),
        myRole: r.team.leaderId === caller.sub ? 'leader' : 'member',
        tournament: this.tournamentSummary(r.team.tournament),
      }))
      .sort((a, b) => +a.tournament.startDate - +b.tournament.startDate);
  }

  async findOne(id: string, caller?: JwtUser) {
    const team = await this.getTeam(id);
    const t = await this.tournaments.getVisible(team.tournamentId, caller);
    const members = await this.members.find({ where: { teamId: id }, order: { joinedAt: 'ASC' } });
    return {
      ...this.summary(team, t, members.length, canManage(t, caller) || members.some((m) => m.userId === caller?.sub)),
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
    await this.lockedTeam(id, async (m, t, team, emit) => {
      this.assertLeader(team, caller, true);
      this.assertTournamentOpen(t);
      const identityChange = dto.name !== undefined || dto.shortName !== undefined || dto.logoUrl !== undefined;
      if (identityChange) this.assertIdentityOpen(team, caller);

      if (dto.name !== undefined) team.name = dto.name;
      if (dto.shortName !== undefined) team.shortName = dto.shortName;
      if (dto.logoUrl !== undefined && dto.logoUrl !== team.logoUrl) {
        await this.images.removeByUrl(m, team.logoUrl);
        team.logoUrl = dto.logoUrl;
      }

      if (dto.captainId === null) {
        team.captainId = null;
      } else if (dto.captainId !== undefined && dto.captainId !== team.captainId) {
        if (!(await m.exists(TeamMember, { where: { teamId: team.id, userId: dto.captainId } }))) {
          throw unprocessable('captain_not_member', 'The captain must be a member of this team.', { captainId: dto.captainId });
        }
        team.captainId = dto.captainId;
      }
      await m.save(team);
      await this.emitUpdated(m, emit, t, team, caller);
    }).catch((err) => {
      throw this.mapUnique(err, dto.name);
    });
    return this.findOne(id, caller);
  }

  /** an uploaded logo, or none (data null). The same rules as changing logoUrl with PATCH */
  async setLogo(id: string, caller: JwtUser, data: Buffer | null) {
    await this.lockedTeam(id, async (m, t, team, emit) => {
      this.assertLeader(team, caller, true);
      this.assertTournamentOpen(t);
      this.assertIdentityOpen(team, caller);
      const old = team.logoUrl;
      if (!data && !old) return;
      team.logoUrl = data ? await this.images.save(m, t.id, data) : null;
      await m.save(team);
      await this.images.removeByUrl(m, old);
      await this.emitUpdated(m, emit, t, team, caller);
    });
    return this.findOne(id, caller);
  }

  private assertTournamentOpen(t: Tournament) {
    if (t.status === TournamentStatus.COMPLETED || t.status === TournamentStatus.CANCELLED) {
      throw conflict('tournament_locked', `The tournament is ${t.status}.`, { status: t.status });
    }
  }

  /** name, short name and logo: only while the team is forming, except for an admin */
  private assertIdentityOpen(team: Team, caller: JwtUser) {
    if (!rosterOpen(team) && !isAdmin(caller)) {
      throw conflict('team_locked', 'Name, short name and logo can only change while the team is forming. Withdraw it first.', {
        status: team.status,
      });
    }
  }

  private async emitUpdated(m: EntityManager, emit: Emit, t: Tournament, team: Team, caller: JwtUser) {
    emit('competition.team_updated', {
      actorId: caller.sub,
      notify: await memberIds(m, team.id),
      data: {
        teamId: team.id,
        tournamentId: t.id,
        name: team.name,
        leaderId: team.leaderId,
        captainId: team.captainId,
      },
    });
  }

  /** disband: frees every member, cancels open requests; allowed until the tournament starts */
  async disband(id: string, caller: JwtUser): Promise<void> {
    await this.lockedTeam(id, async (m, t, team, emit) => {
      this.assertLeader(team, caller, true);
      if (!notStarted(t)) {
        throw conflict('tournament_started', 'A team cannot be disbanded once the tournament has started.', { status: t.status });
      }
      await cancelPendingRequests(m, emit, { teamId: team.id }, caller.sub);
      const members = await memberIds(m, team.id);
      await m.delete(TeamMember, { teamId: team.id });
      await m.softDelete(Team, { id: team.id });
      await this.images.removeByUrl(m, team.logoUrl);
      emit('competition.team_deleted', {
        actorId: caller.sub,
        notify: members,
        data: { teamId: team.id, tournamentId: t.id },
      });
    });
  }

  /** forming|rejected -> pending: the admin reviews it; the roster locks */
  async submit(id: string, caller: JwtUser) {
    await this.lockedTeam(id, async (m, t, team, emit) => {
      this.assertLeader(team, caller, false);
      if (!rosterOpen(team)) {
        throw conflict('team_not_forming', `The team is already ${team.status}.`, { status: team.status });
      }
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
      emit('competition.team_submitted', {
        actorId: caller.sub,
        notify: [team.leaderId],
        data: { teamId: team.id, tournamentId: t.id, leaderId: team.leaderId },
      });
      // roster is locked now: open invites / join requests can no longer be accepted
      await cancelPendingRequests(m, emit, { teamId: team.id }, caller.sub);
    });
    return this.findOne(id, caller);
  }

  /** pending|approved -> forming, before the tournament starts */
  async withdraw(id: string, caller: JwtUser) {
    await this.lockedTeam(id, async (m, t, team, emit) => {
      this.assertLeader(team, caller, false);
      if (team.status !== TeamStatus.PENDING && team.status !== TeamStatus.APPROVED) {
        throw conflict('team_not_submitted', 'Only a pending or approved team can be withdrawn.', { status: team.status });
      }
      if (!notStarted(t)) {
        throw conflict('tournament_started', 'The tournament has already started.', { status: t.status });
      }
      Object.assign(team, { status: TeamStatus.FORMING, seed: null, submittedAt: null, reviewedAt: null, reviewedById: null });
      await m.save(team);
      await this.emitWithdrawn(m, emit, team, caller.sub);
    });
    return this.findOne(id, caller);
  }

  // ================= admin review =================

  /** an admin, or the organizer who created the tournament */
  async approve(id: string, admin: JwtUser) {
    await this.lockedTeam(id, async (m, t, team, emit) => {
      assertCanManage(t, admin);
      if (team.status !== TeamStatus.PENDING) {
        throw conflict('team_not_pending', `Only a pending team can be approved (this one is ${team.status}).`, {
          status: team.status,
        });
      }
      if (t.status !== TournamentStatus.REGISTRATION_OPEN && t.status !== TournamentStatus.REGISTRATION_CLOSED) {
        throw conflict('tournament_locked', `The tournament is ${t.status}.`, { status: t.status });
      }
      const approved = await m.count(Team, { where: { tournamentId: t.id, status: TeamStatus.APPROVED } });
      if (approved >= t.maxTeams) {
        throw conflict('tournament_full', `The tournament already has ${t.maxTeams} approved teams.`, { maxTeams: t.maxTeams });
      }
      Object.assign(team, { status: TeamStatus.APPROVED, reviewedAt: new Date(), reviewedById: admin.sub, rejectionReason: null });
      await m.save(team);
      const players = await memberIds(m, team.id);
      emit('competition.team_registered', {
        actorId: admin.sub,
        notify: players,
        data: { teamId: team.id, tournamentId: t.id, name: team.name, players },
      });
    });
    return this.findOne(id, admin);
  }

  /** pending (or approved, before the start) -> rejected; the leader can fix and resubmit */
  async reject(id: string, admin: JwtUser, reason?: string) {
    await this.lockedTeam(id, async (m, t, team, emit) => {
      assertCanManage(t, admin);
      if (team.status !== TeamStatus.PENDING && team.status !== TeamStatus.APPROVED) {
        throw conflict('team_not_submitted', `Only a pending or approved team can be rejected (this one is ${team.status}).`, {
          status: team.status,
        });
      }
      if (!notStarted(t)) {
        throw conflict('tournament_started', 'The tournament has already started.', { status: t.status });
      }
      const wasApproved = team.status === TeamStatus.APPROVED;
      Object.assign(team, {
        status: TeamStatus.REJECTED,
        seed: null,
        reviewedAt: new Date(),
        reviewedById: admin.sub,
        rejectionReason: reason?.trim() || null,
      });
      await m.save(team);
      emit('competition.team_rejected', {
        actorId: admin.sub,
        notify: [team.leaderId],
        data: { teamId: team.id, tournamentId: t.id, leaderId: team.leaderId, reason: team.rejectionReason },
      });
      // stats-service counted it since team_registered, and only listens to team_withdrawn
      if (wasApproved) await this.emitWithdrawn(m, emit, team, admin.sub);
    });
    return this.findOne(id, admin);
  }

  // ================= members =================

  /** the leader removes someone, or a member leaves on their own */
  async removeMember(teamId: string, userId: string, caller: JwtUser): Promise<void> {
    await this.lockedTeam(teamId, async (m, _t, team, emit) => {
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
      emit('competition.team_member_left', {
        actorId: caller.sub,
        notify: [userId, team.leaderId],
        data: {
          teamId,
          tournamentId: team.tournamentId,
          userId,
          removedById: caller.sub === userId ? null : caller.sub, // null: they left on their own
        },
      });
    });
  }

  // ================= shared with RequestsService =================

  async getTeam(id: string, m: EntityManager = this.dataSource.manager): Promise<Team> {
    const team = await m.findOne(Team, { where: { id } });
    if (!team) throw notFound('team_not_found', 'Team not found.', { teamId: id });
    return team;
  }

  /** a transaction with the team's tournament locked; the team is read again after the lock */
  async lockedTeam<T>(id: string, fn: (m: EntityManager, t: Tournament, team: Team, emit: Emit) => Promise<T>): Promise<T> {
    const { tournamentId } = await this.getTeam(id);
    return this.tournaments.locked(tournamentId, async (m, t, emit) => fn(m, t, await this.getTeam(id, m), emit));
  }

  assertLeader(team: Team, caller: JwtUser, adminAllowed: boolean): void {
    if (team.leaderId === caller.sub) return;
    if (adminAllowed && isAdmin(caller)) return;
    throw forbidden('not_team_leader', 'Only the team leader can do this.');
  }

  /** roster open + registration open + a free place: the team can take a new member */
  async assertCanGrow(m: EntityManager, t: Tournament, team: Team): Promise<void> {
    if (!rosterOpen(team)) {
      throw conflict('roster_locked', `The roster is locked while the team is ${team.status}.`, { status: team.status });
    }
    assertRegistrationOpen(t);
    if ((await m.count(TeamMember, { where: { teamId: team.id } })) >= t.maxPlayersPerTeam) {
      throw conflict('team_full', `The team already has ${t.maxPlayersPerTeam} players.`, { max: t.maxPlayersPerTeam });
    }
  }

  async assertNotInTeam(m: EntityManager, tournamentId: string, userId: string, code: string, message: string): Promise<void> {
    const row = await m.findOne(TeamMember, { where: { tournamentId, userId }, select: { teamId: true } });
    if (row) throw conflict(code, message, { userId, teamId: row.teamId });
  }

  /** moderators record the goals: they can't play in the tournament they moderate */
  async assertNotModerators(m: EntityManager, tournamentId: string, userIds: string[]): Promise<void> {
    if (!userIds.length) return;
    const rows = await m.find(TournamentModerator, { where: { tournamentId, userId: In(userIds) } });
    if (rows.length) {
      throw conflict('moderator_cannot_play', 'A moderator of this tournament cannot play in it.', {
        userIds: rows.map((r) => r.userId),
      });
    }
  }

  /** the database's own guards, in case a rule above is ever bypassed */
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
      ownerId: team.leaderId, // same as leaderId; no service reads it any more
      status: team.status,
      isActive: !team.deletedAt,
    };
  }

  memberIds(teamId: string): Promise<string[]> {
    return memberIds(this.dataSource.manager, teamId);
  }

  // ================= helpers =================

  private async emitWithdrawn(m: EntityManager, emit: Emit, team: Team, actorId: string): Promise<void> {
    emit('competition.team_withdrawn', {
      actorId,
      notify: await memberIds(m, team.id),
      data: { teamId: team.id, tournamentId: team.tournamentId },
    });
  }

  /** every invitee has a player profile, and a gender the tournament takes */
  private async assertInviteesFit(t: Tournament, userIds: string[]) {
    const players = await Promise.all(userIds.map((id) => this.users.findPlayer(id)));
    const unknown = userIds.filter((_, i) => !players[i]);
    if (unknown.length) {
      throw unprocessable('unknown_players', 'These players do not exist (no player profile).', { userIds: unknown });
    }
    userIds.forEach((userId, i) => assertGenderFits(t, userId, players[i]!.gender, false));
  }

  private async assertInviteesFree(m: EntityManager, tournamentId: string, userIds: string[]) {
    if (!userIds.length) return;
    const taken = await m.find(TeamMember, { where: { tournamentId, userId: In(userIds) }, select: { userId: true } });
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

  /** rejectionReason is only for the team's members and admins: everyone else can read teams too */
  private summary(team: Team, t: Tournament, memberCount: number, showReason: boolean) {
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
      seed: team.seed,
      memberCount,
      minPlayers: t.minPlayersPerTeam,
      maxPlayers: t.maxPlayersPerTeam,
      isFull,
      // a player could send a join request right now
      acceptsPlayers: rosterOpen(team) && !isFull && registrationIsOpen(t),
      submittedAt: team.submittedAt,
      reviewedAt: team.reviewedAt,
      rejectionReason: showReason ? team.rejectionReason : null,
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
