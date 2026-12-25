import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { conflict, forbidden, notFound } from '../common/errors.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { assertCanManage, canManage } from '../common/roles.js';
import { UsersClient } from '../integrations/users-client.service.js';
import { TeamMember } from '../teams/entities/team-member.entity.js';
import { cancelPendingRequests } from '../teams/pending-requests.js';
import { Tournament, TournamentStatus } from '../tournaments/entities/tournament.entity.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { TournamentModerator } from './entities/tournament-moderator.entity.js';

@Injectable()
export class ModeratorsService {
  constructor(
    @InjectRepository(TournamentModerator) private readonly moderators: Repository<TournamentModerator>,
    private readonly tournaments: TournamentsService,
    private readonly users: UsersClient,
  ) {}

  /** an admin, or the organizer who created the tournament */
  async list(tournamentId: string, admin: JwtUser) {
    assertCanManage(await this.tournaments.getVisible(tournamentId, admin), admin);
    const rows = await this.moderators.find({ where: { tournamentId }, order: { createdAt: 'ASC' } });
    return rows.map((r) => this.toResponse(r));
  }

  /** a moderator records the goals, so they can't play in the same tournament */
  async add(tournamentId: string, userId: string, admin: JwtUser) {
    assertCanManage(await this.tournaments.getVisible(tournamentId, admin), admin);
    if (!(await this.users.userExists(userId))) {
      throw notFound('user_not_found', 'No user with this id.', { userId });
    }
    return this.tournaments.locked(tournamentId, async (m, t, emit) => {
      assertCanManage(t, admin);
      if (t.status === TournamentStatus.COMPLETED || t.status === TournamentStatus.CANCELLED) {
        throw conflict('tournament_locked', `The tournament is ${t.status}.`, { status: t.status });
      }
      if (await m.exists(TournamentModerator, { where: { tournamentId, userId } })) {
        throw conflict('already_moderator', 'This user is already a moderator of this tournament.', { userId });
      }
      const member = await m.findOne(TeamMember, { where: { tournamentId, userId } });
      if (member) {
        throw conflict('moderator_is_player', 'This user plays in this tournament, so they cannot moderate it.', {
          userId,
          teamId: member.teamId,
        });
      }
      const row = await m.save(m.create(TournamentModerator, { tournamentId, userId, assignedById: admin.sub }));
      // their open invites and join requests here can no longer be accepted
      await cancelPendingRequests(m, emit, { tournamentId, userId }, admin.sub);
      emit('competition.moderator_assigned', { actorId: admin.sub, notify: [userId], data: { tournamentId, userId } });
      return this.toResponse(row);
    });
  }

  async remove(tournamentId: string, userId: string, admin: JwtUser): Promise<void> {
    await this.tournaments.locked(tournamentId, async (m, t, emit) => {
      assertCanManage(t, admin);
      const res = await m.delete(TournamentModerator, { tournamentId, userId });
      if (!res.affected) {
        throw notFound('moderator_not_found', 'This user is not a moderator of this tournament.', { userId });
      }
      emit('competition.moderator_removed', { actorId: admin.sub, notify: [userId], data: { tournamentId, userId } });
    });
  }

  /**
   * For the website: is the caller on this tournament's moderator list? The creator and admins are not
   * counted: the website already knows them, and this keeps its buttons in line with what the routes accept.
   * 404 for a tournament the caller can't see.
   */
  async isListedModerator(tournamentId: string, user: JwtUser): Promise<{ isModerator: boolean }> {
    await this.tournaments.getVisible(tournamentId, user);
    return { isModerator: await this.moderators.exists({ where: { tournamentId, userId: user.sub } }) };
  }

  /**
   * For match-service: is this user a moderator or the creator of the tournament? The route has no token,
   * so it can't see roles; match-service checks for admins in its own token.
   */
  async isModerator(tournamentId: string, userId: string): Promise<boolean> {
    if (await this.moderators.exists({ where: { tournamentId, userId } })) return true;
    return this.tournaments.isCreator(tournamentId, userId);
  }

  isCreator(tournamentId: string, userId: string): Promise<boolean> {
    return this.tournaments.isCreator(tournamentId, userId);
  }

  /** admins, the organizer of this tournament, and its moderators */
  async assertCanModerate(m: EntityManager, t: Tournament, user: JwtUser): Promise<void> {
    if (canManage(t, user)) return;
    if (await m.exists(TournamentModerator, { where: { tournamentId: t.id, userId: user.sub } })) return;
    throw forbidden('not_moderator', 'Only a moderator or the organizer of this tournament, or an admin, can do this.', {
      tournamentId: t.id,
    });
  }

  private toResponse(r: TournamentModerator) {
    return { tournamentId: r.tournamentId, userId: r.userId, assignedById: r.assignedById, createdAt: r.createdAt };
  }
}
