import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { toSqlOrder } from '../common/dto/sort.dto.js';
import { badRequest, conflict, notFound, unprocessable } from '../common/errors.js';
import { assertCanManage, canManage, isAdmin } from '../common/roles.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { Fixture } from '../brackets/entities/fixture.entity.js';
import { FixtureStatus } from '../brackets/fixture.types.js';
import { ImagesService } from '../images/images.service.js';
import { EventsService } from '../messaging/events.service.js';
import { TournamentModerator } from '../moderators/entities/tournament-moderator.entity.js';
import type { Emit } from '../messaging/events.service.js';
import { Team, TeamStatus } from '../teams/entities/team.entity.js';
import { cancelPendingRequests } from '../teams/pending-requests.js';
import { tournamentPlayerIds } from '../teams/team-members.js';
import { CreateTournamentDto } from './dto/create-tournament.dto.js';
import { TournamentQueryDto } from './dto/tournament-query.dto.js';
import { UpdateTournamentDto } from './dto/update-tournament.dto.js';
import { Seeding, Tournament, TournamentFormat, TournamentStatus as S } from './entities/tournament.entity.js';
import { assertTransition } from './tournament-rules.js';

type TeamCounts = Record<'forming' | 'pending' | 'approved' | 'rejected', number>;
const emptyCounts = (): TeamCounts => ({ forming: 0, pending: 0, approved: 0, rejected: 0 });

// fields that can still change once registration has opened (seeding and the half length too,
// since no match exists before the start)
const EDITABLE_AFTER_OPEN = new Set([
  'name', 'description', 'startDate', 'endDate', 'registrationDeadline', 'seeding', 'halfDurationMinutes',
]);

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');
const NULLABLE = new Set(['description', 'endDate']);

/** ISO week dates pass @IsDateString but not new Date(): refuse them instead of failing in the database */
function toDate(field: string, v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(+d)) {
    throw badRequest('invalid_input', `${field} must be an ISO 8601 date.`, { fields: { [field]: ['not a valid date'] } });
  }
  return d;
}

@Injectable()
export class TournamentsService {
  constructor(
    @InjectRepository(Tournament) private readonly tournaments: Repository<Tournament>,
    private readonly dataSource: DataSource,
    private readonly events: EventsService,
    private readonly images: ImagesService,
  ) {}

  /** saves the creator in createdById; organizers only run their own tournaments */
  async create(adminId: string, dto: CreateTournamentDto) {
    const t = this.tournaments.create({ ...this.fromDto(dto), createdById: adminId });
    this.validate(t);
    await this.events.transaction(async (m, emit) => {
      await m.save(t);
      emit('competition.tournament_created', this.adminEvent(t, adminId, { name: t.name }));
    });
    return this.findOneUnchecked(t.id);
  }

  /** players never see drafts; an organizer sees their own */
  /** The tournaments where the caller is on the moderator list, with the same options and answer as findAll */
  findModerated(query: TournamentQueryDto, caller: JwtUser) {
    return this.findAll(query, caller, caller.sub);
  }

  /** moderatedBy: only the tournaments that user moderates, never drafts (a moderator can't open one) */
  async findAll(query: TournamentQueryDto, caller?: JwtUser, moderatedBy?: string) {
    const { page, limit, search, status, format, gender, sort, order } = query;
    const qb = this.tournaments.createQueryBuilder('t');
    if (status) qb.andWhere('t.status = :status', { status });
    if (moderatedBy) {
      qb.andWhere('t.status <> :draft', { draft: S.DRAFT });
      qb.andWhere((sub) => {
        const moderates = sub
          .subQuery()
          .select('1')
          .from(TournamentModerator, 'm')
          .where('m.tournamentId = t.id')
          .andWhere('m.userId = :moderatedBy')
          .getQuery();
        return `EXISTS ${moderates}`;
      });
      qb.setParameter('moderatedBy', moderatedBy);
    } else if (caller?.roles.includes(UserRole.ORGANIZER) && !isAdmin(caller)) {
      qb.andWhere('(t.status <> :draft OR t.createdById = :me)', { draft: S.DRAFT, me: caller.sub });
    } else if (!isAdmin(caller)) {
      qb.andWhere('t.status <> :draft', { draft: S.DRAFT });
    }
    if (format) qb.andWhere('t.format = :format', { format });
    if (gender) qb.andWhere('t.gender = :gender', { gender });
    if (search?.trim()) qb.andWhere('t.name ILIKE :search', { search: `%${escapeLike(search.trim())}%` });
    qb.orderBy(`t.${sort}`, toSqlOrder(order)).addOrderBy('t.id', 'ASC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    const counts = await this.teamCounts(items.map((t) => t.id));
    return {
      items: items.map((t) => this.toResponse(t, counts.get(t.id) ?? emptyCounts())),
      total,
      page,
      limit,
    };
  }

  /** an uploaded cover, or none (data null). Allowed in every status: it is only a picture */
  async setCover(id: string, caller: JwtUser, data: Buffer | null) {
    await this.locked(id, async (m, t) => {
      assertCanManage(t, caller);
      const old = t.coverUrl;
      if (!data && !old) return;
      t.coverUrl = data ? await this.images.save(m, t.id, data) : null;
      await m.save(t);
      await this.images.removeByUrl(m, old);
    });
    return this.findOne(id, caller);
  }

  async findOne(id: string, caller?: JwtUser) {
    const t = await this.getVisible(id, caller);
    const counts = await this.teamCounts([t.id]);
    return this.toResponse(t, counts.get(t.id) ?? emptyCounts());
  }

  async update(id: string, dto: UpdateTournamentDto, caller: JwtUser) {
    const adminId = caller.sub;
    const changed = Object.keys(dto).filter((k) => (dto as any)[k] !== undefined);
    const nulls = changed.filter((k) => (dto as any)[k] === null && !NULLABLE.has(k));
    if (nulls.length) {
      throw badRequest('invalid_input', `${nulls[0]} cannot be null.`, {
        fields: Object.fromEntries(nulls.map((k) => [k, ['cannot be null']])),
      });
    }

    await this.locked(id, async (m, t, emit) => {
      assertCanManage(t, caller);
      if (t.status !== S.DRAFT) {
        if (t.status !== S.REGISTRATION_OPEN && t.status !== S.REGISTRATION_CLOSED) {
          throw conflict('tournament_locked', `A ${t.status} tournament cannot be edited.`, { status: t.status });
        }
        const locked = changed.filter((k) => !EDITABLE_AFTER_OPEN.has(k));
        if (locked.length) {
          throw conflict('field_locked', 'Once registration has opened, only name, description, dates, seeding and halfDurationMinutes can change.', {
            fields: locked,
          });
        }
      }

      const { startDate, endDate, registrationDeadline, ...plain } = dto;
      for (const [k, v] of Object.entries(plain)) if (v !== undefined) (t as any)[k] = v;
      if (startDate !== undefined) t.startDate = toDate('startDate', startDate);
      if (endDate !== undefined) t.endDate = toDate('endDate', endDate);
      if (registrationDeadline !== undefined) t.registrationDeadline = toDate('registrationDeadline', registrationDeadline);

      this.validate(t);
      await m.save(t);
      if (changed.length) emit('competition.tournament_updated', this.adminEvent(t, adminId, { name: t.name, fields: changed }));
    });
    return this.findOneUnchecked(id);
  }

  /** only a draft can be deleted, since nothing depends on it yet; later ones are cancelled instead */
  async remove(id: string, caller: JwtUser): Promise<void> {
    await this.locked(id, async (m, t, emit) => {
      assertCanManage(t, caller);
      if (t.status !== S.DRAFT) {
        throw conflict('tournament_not_draft', 'Only a draft can be deleted. Cancel the tournament instead.', {
          status: t.status,
        });
      }
      await m.delete(Tournament, { id: t.id });
      emit('competition.tournament_deleted', this.adminEvent(t, caller.sub, { name: t.name }));
    });
  }

  /** from draft, or again from registration_closed */
  open(id: string, admin: JwtUser) {
    return this.move(id, S.REGISTRATION_OPEN, admin, async (t, _m, emit, from) => {
      if (t.registrationDeadline <= new Date()) {
        throw unprocessable('deadline_passed', 'Move the registration deadline into the future first.', {
          registrationDeadline: t.registrationDeadline,
        });
      }
      if (from !== S.DRAFT) return this.emitStatusChange(emit, t, admin);
      emit(
        'competition.tournament_approved',
        this.adminEvent(t, admin.sub, {
          name: t.name,
          format: t.format,
          startDate: t.startDate,
          endDate: t.endDate,
          registrationDeadline: t.registrationDeadline,
        }),
      );
    });
  }

  closeRegistration(id: string, admin: JwtUser) {
    return this.move(id, S.REGISTRATION_CLOSED, admin, async (t, _m, emit) => this.emitStatusChange(emit, t, admin));
  }

  /** also cancels every match that is not finished, and every open invite / join request */
  cancel(id: string, admin: JwtUser) {
    return this.move(id, S.CANCELLED, admin, async (t, m, emit) => {
      await m.update(
        Fixture,
        { tournamentId: t.id, status: In([FixtureStatus.WAITING, FixtureStatus.SCHEDULED, FixtureStatus.LIVE]) },
        { status: FixtureStatus.CANCELLED },
      );
      emit('competition.tournament_cancelled', {
        actorId: admin.sub,
        notify: await tournamentPlayerIds(m, t.id, false),
        data: { tournamentId: t.id },
      });
      await cancelPendingRequests(m, emit, { tournamentId: t.id }, admin.sub);
    });
  }

  // ---- used by the teams and moderators modules ----

  isCreator(id: string, userId: string): Promise<boolean> {
    return this.tournaments.exists({ where: { id, createdById: userId } });
  }

  /** 404 for unknown ids and, unless the caller runs it, for drafts */
  async getVisible(id: string, caller?: JwtUser, manager?: EntityManager): Promise<Tournament> {
    const repo = manager ? manager.getRepository(Tournament) : this.tournaments;
    const t = await repo.findOne({ where: { id } });
    if (!t || (t.status === S.DRAFT && !canManage(t, caller))) throw this.notFound(id);
    return t;
  }

  /**
   * Runs fn in a transaction holding the tournament's row lock. Every write inside a tournament goes
   * through here, so two requests can't interleave (a team can't withdraw while the bracket is built),
   * and one lock means no deadlocks. Events are sent after the commit. Don't make HTTP calls inside fn.
   */
  locked<T>(id: string, fn: (m: EntityManager, t: Tournament, emit: Emit) => Promise<T>): Promise<T> {
    return this.events.transaction(async (m, emit) => {
      const t = await m.findOne(Tournament, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!t) throw this.notFound(id);
      return fn(m, t, emit);
    });
  }

  // ---- helpers ----

  private async move(
    id: string,
    to: S,
    caller: JwtUser,
    also: (t: Tournament, m: EntityManager, emit: Emit, from: S) => Promise<void>,
  ) {
    await this.locked(id, async (m, t, emit) => {
      assertCanManage(t, caller);
      assertTransition(t, to);
      const from = t.status;
      t.status = to;
      await also(t, m, emit, from);
      await m.save(t);
    });
    return this.findOneUnchecked(id);
  }

  /** an event that only concerns the admin who made the change */
  private adminEvent(t: Tournament, adminId: string, data: Record<string, unknown>) {
    return { actorId: adminId, notify: [adminId], data: { tournamentId: t.id, ...data } };
  }

  private emitStatusChange(emit: Emit, t: Tournament, admin: JwtUser): void {
    emit('competition.tournament_updated', this.adminEvent(t, admin.sub, { name: t.name, fields: ['status'] }));
  }

  private async findOneUnchecked(id: string) {
    const t = await this.getOrFail(id);
    const counts = await this.teamCounts([t.id]);
    return this.toResponse(t, counts.get(t.id) ?? emptyCounts());
  }

  private async getOrFail(id: string): Promise<Tournament> {
    const t = await this.tournaments.findOne({ where: { id } });
    if (!t) throw this.notFound(id);
    return t;
  }

  private fromDto(dto: CreateTournamentDto) {
    return {
      name: dto.name,
      description: dto.description ?? null,
      format: dto.format,
      gender: dto.gender,
      startDate: toDate('startDate', dto.startDate),
      endDate: toDate('endDate', dto.endDate),
      registrationDeadline: toDate('registrationDeadline', dto.registrationDeadline),
      minTeams: dto.minTeams ?? 2,
      maxTeams: dto.maxTeams ?? 16,
      minPlayersPerTeam: dto.minPlayersPerTeam ?? 1,
      maxPlayersPerTeam: dto.maxPlayersPerTeam ?? 11,
      legs: dto.legs ?? 1,
      halfDurationMinutes: dto.halfDurationMinutes ?? 45,
      pointsWin: dto.pointsWin ?? 3,
      pointsDraw: dto.pointsDraw ?? 1,
      pointsLoss: dto.pointsLoss ?? 0,
      seeding: dto.seeding ?? Seeding.RANDOM,
    };
  }

  private validate(t: Tournament): void {
    if (t.minTeams > t.maxTeams) {
      throw unprocessable('invalid_range', 'minTeams must be <= maxTeams.', { minTeams: t.minTeams, maxTeams: t.maxTeams });
    }
    if (t.minPlayersPerTeam > t.maxPlayersPerTeam) {
      throw unprocessable('invalid_range', 'minPlayersPerTeam must be <= maxPlayersPerTeam.', {
        minPlayersPerTeam: t.minPlayersPerTeam,
        maxPlayersPerTeam: t.maxPlayersPerTeam,
      });
    }
    if (t.format === TournamentFormat.SINGLE_ELIMINATION && t.legs !== 1) {
      throw unprocessable('invalid_legs', 'A single elimination tournament has 1 leg.', { legs: t.legs });
    }
    if (!(t.pointsWin > t.pointsDraw && t.pointsDraw >= t.pointsLoss)) {
      throw unprocessable('invalid_points', 'Points must follow: win > draw >= loss.', {
        pointsWin: t.pointsWin,
        pointsDraw: t.pointsDraw,
        pointsLoss: t.pointsLoss,
      });
    }
    if (t.registrationDeadline > t.startDate) {
      throw unprocessable('invalid_dates', 'registrationDeadline must be on or before startDate.');
    }
    if (t.endDate && t.endDate < t.startDate) {
      throw unprocessable('invalid_dates', 'endDate must be on or after startDate.');
    }
  }

  private async teamCounts(ids: string[]): Promise<Map<string, TeamCounts>> {
    const map = new Map<string, TeamCounts>();
    if (!ids.length) return map;
    const rows: { tournamentId: string; status: TeamStatus; count: string }[] = await this.dataSource
      .getRepository(Team)
      .createQueryBuilder('team')
      .select('team.tournamentId', 'tournamentId')
      .addSelect('team.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where({ tournamentId: In(ids) })
      .groupBy('team.tournamentId')
      .addGroupBy('team.status')
      .getRawMany();
    for (const r of rows) {
      const c = map.get(r.tournamentId) ?? emptyCounts();
      c[r.status] = Number(r.count);
      map.set(r.tournamentId, c);
    }
    return map;
  }

  private toResponse(t: Tournament, teams: TeamCounts) {
    return {
      id: t.id,
      name: t.name,
      description: t.description,
      coverUrl: t.coverUrl,
      format: t.format,
      gender: t.gender,
      status: t.status,
      startDate: t.startDate,
      endDate: t.endDate,
      registrationDeadline: t.registrationDeadline,
      registrationOpen: t.status === S.REGISTRATION_OPEN && new Date() <= t.registrationDeadline,
      minTeams: t.minTeams,
      maxTeams: t.maxTeams,
      minPlayersPerTeam: t.minPlayersPerTeam,
      maxPlayersPerTeam: t.maxPlayersPerTeam,
      legs: t.legs,
      halfDurationMinutes: t.halfDurationMinutes,
      pointsWin: t.pointsWin,
      pointsDraw: t.pointsDraw,
      pointsLoss: t.pointsLoss,
      seeding: t.seeding,
      winnerTeamId: t.winnerTeamId,
      startedAt: t.startedAt,
      completedAt: t.completedAt,
      teams,
      createdById: t.createdById,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  }

  private notFound(id: string) {
    return notFound('tournament_not_found', 'Tournament not found.', { tournamentId: id });
  }
}
