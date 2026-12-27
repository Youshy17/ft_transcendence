import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useMatchPlayers } from '../../api/matchQueries';
import { useTournamentStats } from '../../api/statsQueries';
import type { LeaderboardRow } from '../../api/statsTypes';
import { publicName } from '../../api/userQueries';
import type { PublicUser } from '../../api/userTypes';
import { teamColor } from '../matches/matchModel';
import { PlayerPicture } from '../PlayerPicture';
import { profilePath } from '../profilePath';

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

function Cards({ yellow, red }: { yellow: number; red: number }) {
  return (
    <span className="tour-cards">
      {yellow > 0 && <span><i className="tour-card" aria-hidden="true" />{yellow}</span>}
      {red > 0 && <span><i className="tour-card tour-card--red" aria-hidden="true" />{red}</span>}
      <span className="visually-hidden">{[yellow && plural(yellow, 'yellow card'), red && plural(red, 'red card')].filter(Boolean).join(', ')}</span>
    </span>
  );
}

function Leaders({ id, title, rows, empty, nameOf, userOf, value }: {
  id: string;
  title: string;
  rows: readonly LeaderboardRow[];
  empty: string;
  nameOf: (userId: string) => string;
  userOf: (userId: string) => PublicUser | undefined;
  value: (row: LeaderboardRow) => ReactNode;
}) {
  return (
    <section className="tour-leaders-list" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {rows.length === 0 ? <p className="tour-leaders-empty">{empty}</p> : (
        <ol role="list">
          {rows.map((row) => (
            <li key={row.userId} className={row.rank === 1 ? 'tour-leader--first' : undefined}>
              <span className="tour-rank">{row.rank}</span>
              <PlayerPicture user={userOf(row.userId)} name={nameOf(row.userId)} color={row.teamId ? teamColor(row.teamId) : undefined} size={34} />
              <span className="tour-leader-name"><strong><Link to={profilePath(row.userId)}>{nameOf(row.userId)}</Link></strong>{row.teamName && <small>{row.teamName}</small>}</span>
              <span className="tour-leader-value">{value(row)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// Goals, assists and cards, from stats-service, which counts what the match pages record.
export function TournamentStats({ tournamentId }: { tournamentId: string }) {
  const stats = useTournamentStats(tournamentId);
  const rows = stats.data ? [...stats.data.scorers, ...stats.data.assists, ...stats.data.discipline] : [];
  const players = useMatchPlayers(rows.map((row) => row.userId));
  const nameOf = (userId: string) => publicName(players.data?.get(userId), 'Player');
  const userOf = (userId: string) => players.data?.get(userId);
  const summary = stats.data?.summary;

  let content: ReactNode;
  if (stats.isPending) content = <p className="tour-stats-note" role="status">Loading the statistics…</p>;
  else if (stats.isError) {
    content = (
      <div className="tour-stats-note" role="status">
        <p>The statistics could not be loaded.</p>
        <button type="button" className="button match-outline" onClick={() => void stats.refetch()}>Try again</button>
      </div>
    );
  } else if (!summary || summary.matchesPlayed === 0) {
    content = <p className="tour-stats-note">No statistics yet. Goals, assists and cards show up here after the first match.</p>;
  } else {
    const tiles: [string, string][] = [
      ['Matches played', String(summary.matchesPlayed)],
      ['Goals', String(summary.goals)],
      ['Goals per match', summary.goalsPerMatch.toLocaleString('en', { maximumFractionDigits: 1 })],
    ];
    content = (
      <>
        <dl className="tour-stat-tiles">
          {tiles.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className="tour-leaders">
          <Leaders id="scorers-title" title="Top scorers" rows={stats.data?.scorers ?? []} empty="No goals yet." nameOf={nameOf} userOf={userOf}
            value={(row) => <>{row.goals}<span className="visually-hidden">{row.goals === 1 ? ' goal' : ' goals'}</span></>} />
          <Leaders id="assists-title" title="Top assists" rows={stats.data?.assists ?? []} empty="No assists yet." nameOf={nameOf} userOf={userOf}
            value={(row) => <>{row.assists}<span className="visually-hidden">{row.assists === 1 ? ' assist' : ' assists'}</span></>} />
          <Leaders id="discipline-title" title="Most cards" rows={stats.data?.discipline ?? []} empty="No cards yet: a clean tournament so far." nameOf={nameOf} userOf={userOf}
            value={(row) => <Cards yellow={row.yellowCards} red={row.redCards} />} />
        </div>
      </>
    );
  }

  return (
    <section className="match-panel tour-stats" id="statistics" aria-labelledby="stats-title">
      <div className="tour-section-head">
        <h2 id="stats-title">Statistics</h2>
        <span>Updated after every match</span>
      </div>
      {content}
    </section>
  );
}
