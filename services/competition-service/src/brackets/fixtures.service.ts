import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { conflict, forbidden, unprocessable } from '../common/errors.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { assertCanManage } from '../common/roles.js';
import type { Emit } from '../messaging/events.service.js';
import { ModeratorsService } from '../moderators/moderators.service.js';
import { membersByTeam, tournamentPlayerIds } from '../teams/team-members.js';
import { Tournament, TournamentFormat, TournamentStatus } from '../tournaments/entities/tournament.entity.js';
import { assertTransition } from '../tournaments/tournament-rules.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { BracketsService } from './brackets.service.js';
import { FixtureResultDto } from './dto/fixture-result.dto.js';
import { Fixture } from './entities/fixture.entity.js';
import { emitFixtureReady, emitFixtureTeamsChanged } from './fixture-events.js';
import { DecidedBy, FixtureStatus as S, NextSlot } from './fixture.types.js';
import { decideWinner, ResultInput } from './result-rules.js';
import type { MatchResultCorrectedEvent } from '../messaging/consumers/match-events.js';

/** what happens to a fixture once the tournament runs: its date, its result, and what follows from it */
@Injectable()
export class FixturesService {
  constructor(
    private readonly brackets: BracketsService,
    private readonly moderators: ModeratorsService,
    private readonly tournaments: TournamentsService,
    private readonly dataSource: DataSource,
  ) {}

  async schedule(id: string, scheduledAt: Date, user: JwtUser) {
    await this.lockedFixture(id, async (m, t, f, emit) => {
      await this.moderators.assertCanModerate(m, t, user);
      this.assertInProgress(t);
      if (f.status !== S.WAITING && f.status !== S.SCHEDULED) {
        throw conflict('fixture_locked', `A ${f.status} match cannot be rescheduled.`, { status: f.status });
      }
      if (scheduledAt <= new Date()) {
        throw unprocessable('date_in_past', 'The match date must be in the future.', { scheduledAt });
      }
      f.scheduledAt = scheduledAt;
      await m.save(f);
      const members = await membersByTeam(m, [f.homeTeamId, f.awayTeamId].filter(Boolean));
      emit('competition.fixture_scheduled', {
        actorId: user.sub,
        notify: [...members.values()].flat(),
        data: { fixtureId: f.id, tournamentId: t.id, scheduledAt },
      });
    });
    return this.brackets.findOne(id);
  }

  /** by hand, for development: in production results only come from match-service */
  async setResult(id: string, dto: FixtureResultDto, admin: JwtUser) {
    if (process.env.NODE_ENV === 'production') {
      throw forbidden('development_only', 'Results come from match-service. This route only exists in development.');
    }
    await this.lockedFixture(id, (m, t, f, emit) => {
      assertCanManage(t, admin);
      return this.applyResult(m, t, f, dto, admin.sub, emit);
    });
    return this.brackets.findOne(id);
  }

  /** saves the result, then moves the winner forward or completes the tournament */
  async applyResult(
    m: EntityManager,
    t: Tournament,
    f: Fixture,
    result: ResultInput,
    actorId: string | null,
    emit: Emit,
  ): Promise<void> {
    this.assertInProgress(t);
    if (f.status === S.FINISHED) {
      throw conflict('fixture_finished', 'This match already has a result.', { homeScore: f.homeScore, awayScore: f.awayScore });
    }
    if (f.status !== S.SCHEDULED && f.status !== S.LIVE) {
      throw conflict('fixture_not_ready', `A ${f.status} match cannot get a result.`, { status: f.status });
    }
    const knockout = t.format === TournamentFormat.SINGLE_ELIMINATION;
    Object.assign(f, {
      ...decideWinner(f, result, knockout),
      homeScore: result.homeScore,
      awayScore: result.awayScore,
      status: S.FINISHED,
    });
    await m.save(f);

    if (f.nextFixtureId) return this.advance(m, t, f, actorId, emit);
    if (knockout) return this.complete(m, t, f.winnerTeamId, actorId, emit);
    const left = await m.count(Fixture, { where: { tournamentId: t.id, status: In([S.SCHEDULED, S.LIVE]) } });
    if (left > 0) return;
    const [first] = await this.brackets.computeStandings(m, t);
    await this.complete(m, t, first.teamId, actorId, emit);
  }

  /**
   * A finished match was corrected in match-service. Saves the new result; in a knockout, a new winner
   * takes the old one's place in the next match; a completed tournament gets a new champion when
   * the final, or first place in the league, changed.
   */
  async correctResult(m: EntityManager, t: Tournament, f: Fixture, c: MatchResultCorrectedEvent, emit: Emit): Promise<void> {
    if (t.status !== TournamentStatus.IN_PROGRESS && t.status !== TournamentStatus.COMPLETED) {
      throw conflict('tournament_not_in_progress', `The tournament is ${t.status}.`, { status: t.status });
    }
    if (f.status !== S.FINISHED) {
      throw conflict('fixture_not_finished', `A ${f.status} match has no result to correct.`, { status: f.status });
    }
    const knockout = t.format === TournamentFormat.SINGLE_ELIMINATION;
    const actorId = c.actorId ?? null;
    const oldWinner = f.winnerTeamId;
    Object.assign(f, {
      ...this.correctedWinner(f, c, knockout),
      homeScore: c.homeScore,
      awayScore: c.awayScore,
      awarded: c.awarded ?? false,
      correctedAt: c.correctedAt,
      correctedById: actorId,
      correctionReason: c.reason ?? null,
    });
    await m.save(f);

    if (knockout && f.winnerTeamId !== oldWinner) {
      if (f.nextFixtureId) await this.replaceInNext(m, t, f, oldWinner, actorId, emit);
      else if (t.status === TournamentStatus.COMPLETED) await this.changeChampion(m, t, f.winnerTeamId, actorId, c.reason, emit);
    }
    if (!knockout && t.status === TournamentStatus.COMPLETED) {
      const [first] = await this.brackets.computeStandings(m, t);
      if (first && first.teamId !== t.winnerTeamId) await this.changeChampion(m, t, first.teamId, actorId, c.reason, emit);
    }
  }

  /** a transaction with the fixture's tournament locked; the fixture is read again after the lock */
  async lockedFixture<T>(id: string, fn: (m: EntityManager, t: Tournament, f: Fixture, emit: Emit) => Promise<T>): Promise<T> {
    const { tournamentId } = await this.getFixture(this.dataSource.manager, id);
    return this.tournaments.locked(tournamentId, async (m, t, emit) => fn(m, t, await this.getFixture(m, id), emit));
  }

  // ================= helpers =================

  private async advance(m: EntityManager, t: Tournament, f: Fixture, actorId: string | null, emit: Emit): Promise<void> {
    const next = await this.getFixture(m, f.nextFixtureId);
    if (f.nextSlot === NextSlot.HOME) next.homeTeamId = f.winnerTeamId;
    else next.awayTeamId = f.winnerTeamId;
    const ready = Boolean(next.homeTeamId && next.awayTeamId);
    if (ready) next.status = S.SCHEDULED;
    await m.save(next);
    if (ready) emitFixtureReady(emit, t, next, await membersByTeam(m, [next.homeTeamId, next.awayTeamId]), actorId);
  }

  /** an awarded win goes to the team named; otherwise the usual rules, as for a first result */
  private correctedWinner(f: Fixture, c: MatchResultCorrectedEvent, knockout: boolean) {
    if (!c.awarded) return decideWinner(f, c, knockout);
    if (c.winnerTeamId !== f.homeTeamId && c.winnerTeamId !== f.awayTeamId) {
      throw unprocessable('invalid_winner', 'An awarded win must go to one of the two teams.', { winnerTeamId: c.winnerTeamId });
    }
    return { winnerTeamId: c.winnerTeamId, decidedBy: c.decidedBy ?? DecidedBy.REGULAR };
  }

  private async replaceInNext(m: EntityManager, t: Tournament, f: Fixture, oldWinner: string | null, actorId: string | null, emit: Emit) {
    const next = await this.getFixture(m, f.nextFixtureId);
    // match-service refuses a new winner once the next match has started, so this should not happen
    if (next.status !== S.WAITING && next.status !== S.SCHEDULED) {
      throw conflict('next_match_started', `The next match is ${next.status}.`, { nextFixtureId: next.id, status: next.status });
    }
    if (f.nextSlot === NextSlot.HOME) next.homeTeamId = f.winnerTeamId;
    else next.awayTeamId = f.winnerTeamId;
    await m.save(next);
    // a scheduled match already exists in match-service: it gets the new team
    if (next.status === S.SCHEDULED && oldWinner) {
      const members = await membersByTeam(m, [oldWinner, f.winnerTeamId]);
      emitFixtureTeamsChanged(emit, t, next, { removedTeamId: oldWinner, addedTeamId: f.winnerTeamId }, members, actorId);
    }
  }

  private async changeChampion(
    m: EntityManager,
    t: Tournament,
    winnerTeamId: string,
    actorId: string | null,
    reason: string | null | undefined,
    emit: Emit,
  ): Promise<void> {
    const previousWinnerTeamId = t.winnerTeamId;
    t.winnerTeamId = winnerTeamId;
    await m.save(t);
    emit('competition.tournament_winner_changed', {
      actorId,
      notify: await tournamentPlayerIds(m, t.id, true),
      data: { tournamentId: t.id, winnerTeamId, previousWinnerTeamId, reason: reason ?? null },
    });
  }

  private async complete(m: EntityManager, t: Tournament, winnerTeamId: string, actorId: string | null, emit: Emit): Promise<void> {
    assertTransition(t, TournamentStatus.COMPLETED);
    Object.assign(t, { status: TournamentStatus.COMPLETED, winnerTeamId, completedAt: new Date() });
    await m.save(t);
    emit('competition.tournament_completed', {
      actorId,
      notify: await tournamentPlayerIds(m, t.id, true),
      data: { tournamentId: t.id, winnerTeamId },
    });
  }

  private assertInProgress(t: Tournament): void {
    if (t.status !== TournamentStatus.IN_PROGRESS) {
      throw conflict('tournament_not_in_progress', `The tournament is ${t.status}.`, { status: t.status });
    }
  }

  private async getFixture(m: EntityManager, id: string): Promise<Fixture> {
    const f = await m.findOne(Fixture, { where: { id } });
    if (!f) throw this.brackets.notFound(id);
    return f;
  }
}
