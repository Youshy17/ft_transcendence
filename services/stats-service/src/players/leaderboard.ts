import { DataSource } from 'typeorm';
import { SortOrder } from '../common/dto/sort.dto.js';
import { LeaderboardRow, PlayerSort } from './dto.js';

/**
 * How each board ranks players: the first column, then the tie-breakers. Players equal on all of them share a rank.
 * These strings go into the SQL, so they only ever come from this table, never from a request.
 */
const RANKING: Record<PlayerSort, [column: string, direction: 'ASC' | 'DESC'][]> = {
  [PlayerSort.GOALS]: [['goals', 'DESC'], ['assists', 'DESC'], ['matches_played', 'ASC']],
  [PlayerSort.ASSISTS]: [['assists', 'DESC'], ['goals', 'DESC']],
  [PlayerSort.MATCHES_PLAYED]: [['matches_played', 'DESC'], ['starts', 'DESC']],
  [PlayerSort.YELLOW_CARDS]: [['yellow_cards', 'DESC'], ['red_cards', 'DESC']],
  [PlayerSort.RED_CARDS]: [['red_cards', 'DESC'], ['yellow_cards', 'DESC']],
};

/** "asc" is exactly the same board read from the bottom */
const orderBy = (sort: PlayerSort, order: SortOrder) =>
  RANKING[sort]
    .map(([column, best]) => `${column} ${order === SortOrder.DESC ? best : best === 'DESC' ? 'ASC' : 'DESC'}`)
    .join(', ');

/** what a top list leaves out: nobody is a top scorer with 0 goals */
const NOT_ZERO = { goals: 'goals > 0', assists: 'assists > 0', cards: 'red_cards + yellow_cards > 0' };

export interface BoardOptions {
  tournamentId?: string;
  teamId?: string;
  sort: PlayerSort;
  order?: SortOrder;
  only?: keyof typeof NOT_ZERO;
  limit: number;
  offset?: number;
}

/** one row per player: of one tournament (or team), or career totals without a filter */
export async function leaderboard(db: DataSource, options: BoardOptions): Promise<{ items: LeaderboardRow[]; total: number }> {
  const { tournamentId = null, teamId = null, sort, order = SortOrder.DESC, only, limit, offset = 0 } = options;
  const career = !tournamentId && !teamId; // a team plays one tournament, so teamId alone is enough
  const context = (column: string) => (career ? 'NULL::uuid' : `(array_agg(${column}))[1]`);

  const board = `
    SELECT * FROM (
      SELECT user_id,
             ${context('tournament_id')} AS tournament_id,
             ${context('team_id')} AS team_id,
             SUM(matches_played)::int AS matches_played,
             SUM(starts)::int AS starts,
             SUM(goals)::int AS goals,
             SUM(own_goals)::int AS own_goals,
             SUM(assists)::int AS assists,
             SUM(yellow_cards)::int AS yellow_cards,
             SUM(red_cards)::int AS red_cards
      FROM player_tournament_stats
      WHERE ($1::uuid IS NULL OR tournament_id = $1) AND ($2::uuid IS NULL OR team_id = $2)
      GROUP BY user_id
    ) players
    ${only ? `WHERE ${NOT_ZERO[only]}` : ''}`;

  const [{ total }] = await db.query(`SELECT COUNT(*)::int AS total FROM (${board}) b`, [tournamentId, teamId]);
  const items = await db.query(
    `SELECT b.rank::int AS "rank", b.user_id AS "userId", b.tournament_id AS "tournamentId",
            b.team_id AS "teamId", t.name AS "teamName",
            b.matches_played AS "matchesPlayed", b.starts, b.goals, b.own_goals AS "ownGoals", b.assists,
            b.yellow_cards AS "yellowCards", b.red_cards AS "redCards"
     FROM (SELECT *, RANK() OVER (ORDER BY ${orderBy(sort, order)}) AS rank FROM (${board}) r) b
     LEFT JOIN teams t ON t.team_id = b.team_id
     ORDER BY b.rank, b.user_id
     LIMIT $3 OFFSET $4`,
    [tournamentId, teamId, limit, offset],
  );
  return { items, total };
}
