import { EntityManager, In } from 'typeorm';
import { TeamMember } from './entities/team-member.entity.js';
import { TeamStatus } from './entities/team.entity.js';

/** user ids of a team's members, in the order they joined (the leader is first) */
export async function memberIds(m: EntityManager, teamId: string): Promise<string[]> {
  const rows = await m.find(TeamMember, { where: { teamId }, select: { userId: true }, order: { joinedAt: 'ASC' } });
  return rows.map((r) => r.userId);
}

/** teamId -> its members, for many teams at once */
export async function membersByTeam(m: EntityManager, teamIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>(teamIds.map((id) => [id, []]));
  if (!teamIds.length) return map;
  const rows = await m.find(TeamMember, { where: { teamId: In(teamIds) }, order: { joinedAt: 'ASC' } });
  for (const r of rows) map.get(r.teamId).push(r.userId);
  return map;
}

/** everyone playing in the tournament; approvedOnly skips teams that never got in */
export async function tournamentPlayerIds(m: EntityManager, tournamentId: string, approvedOnly: boolean): Promise<string[]> {
  const rows = await m.find(TeamMember, {
    where: { tournamentId, ...(approvedOnly && { team: { status: TeamStatus.APPROVED } }) },
    select: { id: true, userId: true },
  });
  return rows.map((r) => r.userId);
}
