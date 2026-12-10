import { EntityManager, FindOptionsWhere } from 'typeorm';
import { RequestStatus, TeamRequest } from './entities/team-request.entity.js';

/** closes every matching open invite / join request; call it with the tournament locked */
export async function cancelPendingRequests(
  m: EntityManager,
  where: FindOptionsWhere<TeamRequest>,
  byUserId: string,
): Promise<TeamRequest[]> {
  const rows = await m.find(TeamRequest, { where: { ...where, status: RequestStatus.PENDING } });
  for (const r of rows) {
    Object.assign(r, { status: RequestStatus.CANCELLED, respondedAt: new Date(), respondedById: byUserId });
  }
  return m.save(rows);
}
