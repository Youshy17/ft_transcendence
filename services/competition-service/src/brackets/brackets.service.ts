import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { conflict, notFound, unprocessable } from '../common/errors.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { assertCanManage } from '../common/roles.js';
import { Team, TeamStatus } from '../teams/entities/team.entity.js';
import { cancelPendingRequests } from '../teams/pending-requests.js';
import { membersByTeam } from '../teams/team-members.js';
import { Seeding, Tournament, TournamentFormat, TournamentStatus } from '../tournaments/entities/tournament.entity.js';
import { assertTransition, notStarted } from '../tournaments/tournament-rules.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { FixtureQueryDto } from './dto/fixture-query.dto.js';
import { SetSeedsDto } from './dto/set-seeds.dto.js';
import { Fixture } from './entities/fixture.entity.js';
import { emitFixtureReady } from './fixture-events.js';
import { FixtureStatus } from './fixture.types.js';
import { roundRobin } from './generators/round-robin.js';
import { orderTeams } from './generators/seeding.js';
import { knockoutRoundName, singleElimination } from './generators/single-elimination.js';
import { standings, StandingRow } from './standings.js';

const INSERT_CHUNK = 500;
const teamSummary = (t: Team | null) =>
  t ? { id: t.id, name: t.name, shortName: t.shortName, logoUrl: t.logoUrl } : null;

/** seeds, the start of a tournament, and everything people read about its bracket */
@Injectable()
export class BracketsService {
  constructor(
    @InjectRepository(Fixture) private readonly fixtures: Repository<Fixture>,
    private readonly tournaments: TournamentsService,
    private readonly dataSource: DataSource,
  ) {}

  // ================= before the start =================

  async setSeeds(tournamentId: string, dto: SetSeedsDto, admin: JwtUser) {
    return this.tournaments.locked(tournamentId, async (m, t, emit) => {
      assertCanManage(t, admin);
      if (!notStarted(t)) {
        throw conflict('tournament_started', 'Seeds can only change before the tournament starts.', { status: t.status });
      }
      if (t.seeding !== Seeding.MANUAL) {
        throw conflict('seeding_not_manual', "Set the tournament's seeding to manual first.", { seeding: t.seeding });
      }
      const teams = await this.approvedTeams(m, t.id);
      const known = new Set(teams.map((x) => x.id));
      const unknown = dto.seeds.filter((s) => !known.has(s.teamId)).map((s) => s.teamId);
      if (unknown.length) {
        throw unprocessable('team_not_approved', 'Only approved teams of this tournament can have a seed.', { teamIds: unknown });
      }
      const seeds = new Map(dto.seeds.map((s) => [s.teamId, s.seed]));
      for (const team of teams) team.seed = seeds.get(team.id) ?? null;
      await m.save(teams);
      emit('competition.tournament_updated', {
        actorId: admin.sub,
        notify: [admin.sub],
        data: { tournamentId: t.id, name: t.name, fields: ['seeds'] },
      });
      return teams
        .sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity) || a.name.localeCompare(b.name, 'en'))
        .map((x) => ({ ...teamSummary(x), seed: x.seed }));
    });
  }

  /** registration_closed -> in_progress: the bracket is generated once, with the approved teams */
  async start(tournamentId: string, admin: JwtUser) {
    await this.tournaments.locked(tournamentId, async (m, t, emit) => {
      assertCanManage(t, admin);
      assertTransition(t, TournamentStatus.IN_PROGRESS);
      const pending = await m.find(Team, { where: { tournamentId: t.id, status: TeamStatus.PENDING } });
      if (pending.length) {
        throw conflict('teams_pending', 'Approve or reject every pending team first.', {
          teams: pending.map((x) => ({ id: x.id, name: x.name })),
        });
      }
      const teams = await this.approvedTeams(m, t.id);
      if (teams.length < t.minTeams) {
        throw unprocessable('not_enough_teams', `This tournament needs at least ${t.minTeams} approved teams.`, {
          required: t.minTeams,
          actual: teams.length,
        });
      }

      const order = orderTeams(teams, t.seeding === Seeding.MANUAL);
      const planned =
        t.format === TournamentFormat.SINGLE_ELIMINATION ? singleElimination(order) : roundRobin(order, t.legs);
      for (let i = 0; i < planned.length; i += INSERT_CHUNK) {
        await m.insert(Fixture, planned.slice(i, i + INSERT_CHUNK).map((f) => ({ ...f, tournamentId: t.id })));
      }
      t.status = TournamentStatus.IN_PROGRESS;
      t.startedAt = new Date();
      await m.save(t);

      const members = await membersByTeam(m, order);
      emit('competition.tournament_started', {
        actorId: admin.sub,
        notify: [...members.values()].flat(),
        data: { tournamentId: t.id },
      });
      for (const f of planned) {
        if (f.status === FixtureStatus.SCHEDULED) emitFixtureReady(emit, t, f, members, admin.sub);
      }
      // nobody can join a team any more
      await cancelPendingRequests(m, emit, { tournamentId: t.id }, admin.sub);
    });
    return this.tournaments.findOne(tournamentId, admin);
  }

  // ================= read =================

  /** empty rounds before the start */
  async bracket(tournamentId: string, caller?: JwtUser) {
    const t = await this.tournaments.getVisible(tournamentId, caller);
    const fixtures = await this.load({ tournamentId });
    const total = fixtures[fixtures.length - 1]?.round ?? 0;
    return {
      tournamentId: t.id,
      format: t.format,
      status: t.status,
      winnerTeamId: t.winnerTeamId,
      rounds: Array.from({ length: total }, (_, i) => ({
        round: i + 1,
        name: t.format === TournamentFormat.SINGLE_ELIMINATION ? knockoutRoundName(i + 1, total) : `Round ${i + 1}`,
        fixtures: fixtures.filter((f) => f.round === i + 1).map((f) => this.toResponse(f)),
      })),
    };
  }

  async list(tournamentId: string, q: FixtureQueryDto, caller?: JwtUser) {
    await this.tournaments.getVisible(tournamentId, caller);
    const rows = await this.load({ tournamentId, ...(q.round && { round: q.round }), ...(q.status && { status: q.status }) });
    return rows.map((f) => this.toResponse(f));
  }

  async findOne(id: string) {
    const [f] = await this.load({ id });
    if (!f) throw this.notFound(id);
    return this.toResponse(f);
  }

  async standings(tournamentId: string, caller?: JwtUser): Promise<StandingRow[]> {
    const t = await this.tournaments.getVisible(tournamentId, caller);
    if (t.format !== TournamentFormat.ROUND_ROBIN) {
      throw conflict('not_a_league', 'Only a round robin tournament has standings. Use the bracket.', { format: t.format });
    }
    return this.computeStandings(this.dataSource.manager, t);
  }

  async computeStandings(m: EntityManager, t: Tournament): Promise<StandingRow[]> {
    const finished = await m.find(Fixture, { where: { tournamentId: t.id, status: FixtureStatus.FINISHED } });
    return standings(await this.approvedTeams(m, t.id), finished, {
      win: t.pointsWin,
      draw: t.pointsDraw,
      loss: t.pointsLoss,
    });
  }

  // ================= internal (other services) =================

  async findInternal(id: string) {
    const f = await this.fixtures.findOne({ where: { id }, relations: { tournament: true } });
    if (!f) throw this.notFound(id);
    return {
      id: f.id,
      tournamentId: f.tournamentId,
      round: f.round,
      homeTeamId: f.homeTeamId,
      awayTeamId: f.awayTeamId,
      scheduledAt: f.scheduledAt,
      status: f.status,
      knockout: f.tournament.format === TournamentFormat.SINGLE_ELIMINATION,
      halfDurationMinutes: f.tournament.halfDurationMinutes,
      nextFixtureId: f.nextFixtureId,
      tournamentStatus: f.tournament.status,
    };
  }

  // ================= helpers =================

  notFound(id: string) {
    return notFound('fixture_not_found', 'Fixture not found.', { fixtureId: id });
  }

  private approvedTeams(m: EntityManager, tournamentId: string): Promise<Team[]> {
    return m.find(Team, { where: { tournamentId, status: TeamStatus.APPROVED }, order: { createdAt: 'ASC' } });
  }

  private load(where: Partial<Pick<Fixture, 'id' | 'tournamentId' | 'round' | 'status'>>): Promise<Fixture[]> {
    return this.fixtures.find({
      where,
      relations: { homeTeam: true, awayTeam: true },
      order: { round: 'ASC', position: 'ASC' },
    });
  }

  private toResponse(f: Fixture) {
    return {
      id: f.id,
      tournamentId: f.tournamentId,
      round: f.round,
      position: f.position,
      leg: f.leg,
      homeTeamId: f.homeTeamId,
      awayTeamId: f.awayTeamId,
      homeTeam: teamSummary(f.homeTeam),
      awayTeam: teamSummary(f.awayTeam),
      status: f.status,
      scheduledAt: f.scheduledAt,
      homeScore: f.homeScore,
      awayScore: f.awayScore,
      winnerTeamId: f.winnerTeamId,
      decidedBy: f.decidedBy,
      awarded: f.awarded,
      correctedAt: f.correctedAt,
      correctionReason: f.correctionReason,
      nextFixtureId: f.nextFixtureId,
      nextSlot: f.nextSlot,
    };
  }
}
