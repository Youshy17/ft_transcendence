import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useMatches, useMatchTournaments } from '../../api/matchQueries';
import { useLiveMatches } from '../../api/matchSocket';
import { formatDay, matchDate, sortMatches } from './matchModel';
import { MatchRow } from './MatchRow';

const SHOWN = 6;

// Home page: live matches first, then the latest results, then what comes next.
export default function LatestMatches() {
  const matches = useMatches();
  const [now] = useState(() => new Date());
  const shown = useMemo(() => {
    const { live, finished, next } = sortMatches(matches.data ?? [], now);
    const playing = live.slice(0, SHOWN);
    const free = SHOWN - playing.length;
    // half results, half upcoming; more of one when there are few of the other
    const results = finished.slice(0, Math.max(Math.ceil(free / 2), free - next.length));
    return [...playing, ...results, ...next.slice(0, free - results.length)];
  }, [matches.data, now]);
  const tournaments = useMatchTournaments(shown.map((match) => match.tournamentId));
  useLiveMatches({ tournamentIds: shown.map((match) => match.tournamentId) });

  return (
    <section className="section latest-matches" id="matches" aria-labelledby="latest-matches-title">
      <div className="wrap">
        <div className="section-heading tournaments-heading">
          <div>
            <h2 id="latest-matches-title">Latest matches.</h2>
            <p>Live scores, results and the next kick-offs.</p>
          </div>
          <Link className="text-link" to="/matches">View all matches <span aria-hidden="true">↗</span></Link>
        </div>
        {shown.length > 0 ? (
          <ul className="latest-matches-grid" role="list">
            {shown.map((match) => {
              const tournament = tournaments.get(match.tournamentId);
              return <MatchRow key={match.id} match={match} tournament={tournament} caption={[tournament?.name, formatDay(matchDate(match))].filter(Boolean).join(', ')} />;
            })}
          </ul>
        ) : (
          <p className="tournament-empty" role="status">
            {matches.isPending ? 'Loading matches…' : matches.isError ? 'Matches could not be loaded right now. Please try again later.'
              : 'No matches to show yet. They appear here as soon as a tournament starts.'}
          </p>
        )}
      </div>
    </section>
  );
}
