import { Link } from 'react-router';
import type { MatchTournament } from '../../api/matchQueries';
import type { Match } from '../../api/matchTypes';
import { resultNote, sidesOf, statusTag } from './matchModel';
import { Crest, LiveTag, Score } from './MatchParts';

// One match in a list. caption: what the list around it does not say, like the day or the tournament.
export function MatchRow({ match, tournament, caption }: { match: Match; tournament: MatchTournament | undefined; caption?: string }) {
  const sides = sidesOf(match, tournament);
  const played = match.status === 'live' || match.status === 'finished';
  const note = resultNote(match, sides);
  return (
    <li>
      <Link className="match-row" to={`/matches/${match.id}`}>
        {match.status === 'live' ? <LiveTag>Live</LiveTag>
          : <span className="match-row-tag" data-status={match.status}>{statusTag(match)}</span>}
        <span className="match-row-teams">
          {[sides.home, sides.away].map((team) => (
            <span key={team.id} data-result={match.winnerTeamId ? (match.winnerTeamId === team.id ? 'won' : 'lost') : undefined}>
              <Crest team={team} /><span>{team.name}</span>{played && <strong><Score value={team.score} /></strong>}
            </span>
          ))}
          {note && <small>{note}</small>}
          {caption && <small>{caption}</small>}
        </span>
      </Link>
    </li>
  );
}
