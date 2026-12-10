import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import { isAdmin } from '../common/roles.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { Team, TeamStatus } from '../teams/entities/team.entity.js';
import { CreateTournamentDto } from './dto/create-tournament.dto.js';
import { TournamentQueryDto } from './dto/tournament-query.dto.js';
import { UpdateTournamentDto } from './dto/update-tournament.dto.js';
import { Tournament, TournamentStatus as S } from './entities/tournament.entity.js';
import { assertTransition } from './tournament-rules.js';

type TeamCounts = Record<'forming' | 'pending' | 'approved' | 'rejected', number>;
const emptyCounts = (): TeamCounts => ({ forming: 0, pending: 0, approved: 0, rejected: 0 });

// fields an admin may still change once registration has opened
const EDITABLE_AFTER_OPEN = new Set(['name', 'description', 'startDate', 'endDate', 'registrationDeadline']);

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');
const toDate = (v: string | null | undefined) => (v ? new Date(v) : null);

@Injectable()
export class TournamentsService {
  constructor(
    @InjectRepository(Tournament) private readonly tournaments: Repository<Tournament>,
    private readonly dataSource: DataSource,
  ) {}

  async create(adminId: string, dto: CreateTournamentDto) {
    const t = this.tournaments.create({
      name: dto.name,
      description: dto.description ?? null,
      format: dto.format,
      startDate: new Date(dto.startDate),
      endDate: toDate(dto.endDate),
      registrationDeadline: new Date(dto.registrationDeadline),
      minTeams: dto.minTeams ?? 2,
      maxTeams: dto.maxTeams ?? 16,
      minPlayersPerTeam: dto.minPlayersPerTeam ?? 1,
      maxPlayersPerTeam: dto.maxPlayersPerTeam ?? 11,
      createdById: adminId,
    });
    this.validate(t);
    return this.toResponse(await this.tournaments.save(t), emptyCounts());
  }

  /** players never see drafts */
  async findAll(query: TournamentQueryDto, caller: JwtUser) {
    const { page, limit, search, status, format } = query;
    const qb = this.tournaments.createQueryBuilder('t');
    if (status) qb.andWhere('t.status = :status', { status });
    if (!isAdmin(caller)) qb.andWhere('t.status <> :draft', { draft: S.DRAFT });
    if (format) qb.andWhere('t.format = :format', { format });
    if (search?.trim()) qb.andWhere('t.name ILIKE :search', { search: `%${escapeLike(search.trim())}%` });
    qb.orderBy('t.startDate', 'ASC').addOrderBy('t.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    const counts = await this.teamCounts(items.map((t) => t.id));
    return {
      items: items.map((t) => this.toResponse(t, counts.get(t.id) ?? emptyCounts())),
      total,
      page,
      limit,
    };
  }

  async findOne(id: string, caller: JwtUser) {
    const t = await this.getVisible(id, caller);
    const counts = await this.teamCounts([t.id]);
    return this.toResponse(t, counts.get(t.id) ?? emptyCounts());
  }

  async update(id: string, dto: UpdateTournamentDto) {
    const t = await this.getOrFail(id);
    const changed = Object.keys(dto).filter((k) => (dto as any)[k] !== undefined);

    if (t.status !== S.DRAFT) {
      if (t.status !== S.REGISTRATION_OPEN && t.status !== S.REGISTRATION_CLOSED) {
        throw conflict('tournament_locked', `A ${t.status} tournament cannot be edited.`, { status: t.status });
      }
      const locked = changed.filter((k) => !EDITABLE_AFTER_OPEN.has(k));
      if (locked.length) {
        throw conflict('field_locked', 'Once registration has opened, only name, description and dates can change.', {
          fields: locked,
        });
      }
    }

    if (dto.name !== undefined) t.name = dto.name;
    if (dto.description !== undefined) t.description = dto.description;
    if (dto.format !== undefined) t.format = dto.format;
    if (dto.startDate !== undefined) t.startDate = new Date(dto.startDate);
    if (dto.endDate !== undefined) t.endDate = toDate(dto.endDate);
    if (dto.registrationDeadline !== undefined) t.registrationDeadline = new Date(dto.registrationDeadline);
    if (dto.minTeams !== undefined) t.minTeams = dto.minTeams;
    if (dto.maxTeams !== undefined) t.maxTeams = dto.maxTeams;
    if (dto.minPlayersPerTeam !== undefined) t.minPlayersPerTeam = dto.minPlayersPerTeam;
    if (dto.maxPlayersPerTeam !== undefined) t.maxPlayersPerTeam = dto.maxPlayersPerTeam;

    this.validate(t);
    await this.tournaments.save(t);
    return this.findOneUnchecked(id);
  }

  /** only a draft can be deleted (nothing depends on it yet); otherwise cancel it */
  async remove(id: string): Promise<void> {
    const t = await this.getOrFail(id);
    if (t.status !== S.DRAFT) {
      throw conflict('tournament_not_draft', 'Only a draft can be deleted. Cancel the tournament instead.', {
        status: t.status,
      });
    }
    await this.tournaments.delete(t.id);
  }

  open(id: string) {
    return this.move(id, S.REGISTRATION_OPEN, (t) => {
      if (t.registrationDeadline <= new Date()) {
        throw unprocessable('deadline_passed', 'Move the registration deadline into the future first.', {
          registrationDeadline: t.registrationDeadline,
        });
      }
    });
  }

  closeRegistration(id: string) {
    return this.move(id, S.REGISTRATION_CLOSED);
  }

  cancel(id: string) {
    return this.move(id, S.CANCELLED);
  }

  // ---- used by the teams module ----

  /** 404 for unknown ids and, for non-admins, for drafts */
  async getVisible(id: string, caller: JwtUser, manager?: EntityManager): Promise<Tournament> {
    const repo = manager ? manager.getRepository(Tournament) : this.tournaments;
    const t = await repo.findOne({ where: { id } });
    if (!t || (t.status === S.DRAFT && !isAdmin(caller))) throw this.notFound(id);
    return t;
  }

  /** row lock: serialises approvals (capacity) and status moves */
  async getForUpdate(manager: EntityManager, id: string): Promise<Tournament> {
    const t = await manager.findOne(Tournament, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!t) throw this.notFound(id);
    return t;
  }

  // ---- helpers ----

  private async move(id: string, to: S, check?: (t: Tournament) => void) {
    await this.dataSource.transaction(async (manager) => {
      const t = await this.getForUpdate(manager, id);
      assertTransition(t, to);
      check?.(t);
      t.status = to;
      await manager.save(t);
    });
    return this.findOneUnchecked(id);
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
      format: t.format,
      status: t.status,
      startDate: t.startDate,
      endDate: t.endDate,
      registrationDeadline: t.registrationDeadline,
      registrationOpen: t.status === S.REGISTRATION_OPEN && new Date() <= t.registrationDeadline,
      minTeams: t.minTeams,
      maxTeams: t.maxTeams,
      minPlayersPerTeam: t.minPlayersPerTeam,
      maxPlayersPerTeam: t.maxPlayersPerTeam,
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
