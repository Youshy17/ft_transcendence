import { EntityManager, FindOptionsWhere } from 'typeorm';
import type { Emit } from '../messaging/events.service.js';
import { RequestStatus, RequestType, TeamRequest } from './entities/team-request.entity.js';

export function emitRequestCreated(emit: Emit, r: TeamRequest, leaderId: string): void {
  emit('competition.team_request_created', {
    actorId: r.createdById,
    notify: [r.type === RequestType.INVITE ? r.userId : leaderId],
    data: {
      requestId: r.id,
      type: r.type,
      teamId: r.teamId,
      tournamentId: r.tournamentId,
      userId: r.userId,
      createdById: r.createdById,
    },
  });
}

/** accepted, rejected or cancelled: tells the other side (both sides when an admin or the system did it) */
export function emitRequestAnswered(emit: Emit, r: TeamRequest, leaderId: string): void {
  emit('competition.team_request_answered', {
    actorId: r.respondedById,
    notify: [r.userId, leaderId].filter((id) => id !== r.respondedById),
    data: {
      requestId: r.id,
      type: r.type,
      status: r.status,
      teamId: r.teamId,
      tournamentId: r.tournamentId,
      userId: r.userId,
      respondedById: r.respondedById,
    },
  });
}

/** closes every matching open invite / join request; call it with the tournament locked */
export async function cancelPendingRequests(
  m: EntityManager,
  emit: Emit,
  where: FindOptionsWhere<TeamRequest>,
  byUserId: string,
): Promise<void> {
  const rows = await m.find(TeamRequest, {
    where: { ...where, status: RequestStatus.PENDING },
    relations: { team: true },
    withDeleted: true,
  });
  for (const r of rows) {
    Object.assign(r, { status: RequestStatus.CANCELLED, respondedAt: new Date(), respondedById: byUserId });
  }
  await m.save(rows);
  for (const r of rows) emitRequestAnswered(emit, r, r.team.leaderId);
}
