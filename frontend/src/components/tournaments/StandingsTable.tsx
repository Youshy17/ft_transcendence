import type { StandingRow } from '../../api/competitionTypes';
import type { TeamInfo } from '../../api/matchQueries';
import { crestOf } from '../matches/matchModel';
import { Crest } from '../matches/MatchParts';
import './tournaments.css';

const columns = [['P', 'Played'], ['W', 'Won'], ['D', 'Drawn'], ['L', 'Lost']] as const;

// A league table. teams gives the logos; highlight marks some teams (the two of a match), limit keeps the top rows.
export function StandingsTable({ rows, teams, highlight = [], limit }: {
  rows: readonly StandingRow[];
  teams?: ReadonlyMap<string, TeamInfo>;
  highlight?: readonly string[];
  limit?: number;
}) {
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <div className="tour-table">
      <table data-highlight={highlight.length > 0 || undefined}>
        <thead>
          <tr>
            <th scope="col"><abbr title="Position">#</abbr></th><th scope="col">Team</th>
            {columns.map(([short, long]) => <th scope="col" key={short}><abbr title={long}>{short}</abbr></th>)}
            <th scope="col" className="tour-goals"><abbr title="Goals for and against">Goals</abbr></th>
            <th scope="col"><abbr title="Goal difference">GD</abbr></th><th scope="col"><abbr title="Points">Pts</abbr></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.teamId} data-highlight={highlight.includes(row.teamId) || undefined}>
              <td><span className="tour-pos">{row.rank}</span></td>
              <th scope="row"><span><Crest team={crestOf({ id: row.teamId, name: row.teamName, logoUrl: teams?.get(row.teamId)?.logoUrl ?? null })} />{row.teamName}</span></th>
              <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td>
              <td className="tour-goals">{row.goalsFor}:{row.goalsAgainst}</td>
              <td>{row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}</td><td><strong>{row.points}</strong></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
