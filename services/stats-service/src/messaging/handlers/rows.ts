import { EntityManager, EntityTarget, FindOptionsWhere, ObjectLiteral } from 'typeorm';
import { PlayerTournamentStats } from '../../players/player-tournament-stats.entity.js';
import { TeamTournamentStats } from '../../teams/team-tournament-stats.entity.js';
import { Team, TeamStatus } from '../../teams/team.entity.js';
import { Tournament, TournamentStatus } from '../../tournaments/tournament.entity.js';

// Small writes shared by the handlers. Every "ensure" leaves an existing row untouched.

/** inserts what is not there yet; returns how many rows are new */
export async function insertMissing<T extends ObjectLiteral>(m: EntityManager, entity: new () => T, rows: Partial<T>[]): Promise<number> {
  if (!rows.length) return 0;
  const key = m.connection.getMetadata(entity).primaryColumns[0].databaseName;
  const res = await m.createQueryBuilder().insert().into(entity).values(rows as any).orIgnore().returning(key).updateEntity(false).execute();
  return res.raw.length;
}

type NumberKeys<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T];

/** SET goals = goals + 1 in SQL: the value is never read and written back */
export async function add<T extends ObjectLiteral>(
  m: EntityManager,
  entity: EntityTarget<T>,
  where: FindOptionsWhere<T>,
  counters: Partial<Record<NumberKeys<T>, number>>,
): Promise<void> {
  const meta = m.connection.getMetadata(entity);
  const set: Record<string, () => string> = {};
  for (const [property, n] of Object.entries(counters) as [string, number][]) {
    if (!Number.isInteger(n)) throw new Error(`${property}: ${n} is not an integer`); // it is written into the SQL
    if (n) set[property] = () => `"${meta.findColumnWithPropertyName(property).databaseName}" + (${n})`;
  }
  if (Object.keys(set).length) await m.update(entity, where, set as any);
}

/**
 * A match is being played in this tournament. Its tournament and teams usually exist already; they're only
 * missing when they were registered before stats-service first ran, and then they have no name.
 */
export async function ensureMatchRows(m: EntityManager, tournamentId: string, teamIds: string[]): Promise<void> {
  await insertMissing(m, Tournament, [{ tournamentId, status: TournamentStatus.IN_PROGRESS }]);
  await insertMissing(m, Team, teamIds.map((teamId) => ({ teamId, tournamentId, status: TeamStatus.REGISTERED })));
  await insertMissing(m, TeamTournamentStats, teamIds.map((teamId) => ({ tournamentId, teamId })));
}

export async function ensurePlayers(m: EntityManager, tournamentId: string, teamId: string | null, userIds: string[]): Promise<void> {
  await insertMissing(m, PlayerTournamentStats, userIds.map((userId) => ({ tournamentId, userId, teamId })));
}
