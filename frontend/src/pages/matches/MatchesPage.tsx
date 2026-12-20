import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMatchEvents, useMatches, useMatchPlayers, useMatchTournaments } from '../../api/matchQueries';
import type { MatchTournament } from '../../api/matchQueries';
import { useLiveMatches } from '../../api/matchSocket';
import type { Match } from '../../api/matchTypes';
import { publicName } from '../../api/userQueries';
import { dayKey, formatKickOff, matchDate, resultNote, roundName, sidesOf, statusTag } from '../../components/matches/matchModel';
import { Crest, LiveTag, PitchLines, Score } from '../../components/matches/MatchParts';

const NO_DATE = 'none';
const filters = [['all', 'All'], ['live', 'Live'], ['scheduled', 'Upcoming'], ['finished', 'Finished']] as const;
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const dayAndMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

const timeOf = (match: Match) => matchDate(match)?.getTime() ?? Infinity;
const dayOf = (match: Match) => {
  const date = matchDate(match);
  return date ? dayKey(date) : NO_DATE;
};

type CardProps = { match: Match; tournament: MatchTournament | undefined };

// The big card: the match to look at now.
function FeaturedMatch({ match, tournament }: CardProps) {
  const sides = sidesOf(match, tournament);
  const live = match.status === 'live';
  const played = live || match.status === 'finished';
  const events = useMatchEvents(live ? match.id : undefined).data;
  const lastGoal = events?.findLast((event) => event.type === 'goal');
  const players = useMatchPlayers(lastGoal ? [lastGoal.playerId] : []).data;

  return (
    <Link className="match-featured match-pitch" to={`/matches/${match.id}`}>
      <PitchLines />
      <span className="match-card-top">
        {live ? <LiveTag>{statusTag(match, events?.at(-1)?.minute)}</LiveTag> : <span className="match-tag">{played ? 'Full time' : 'Next match'}</span>}
        <span>{[tournament?.name, roundName(match, tournament)].filter(Boolean).join(', ')}</span>
      </span>
      <span className="match-versus">
        <span className="match-versus-team"><Crest team={sides.home} letter /><strong>{sides.home.name}</strong></span>
        <strong className="match-versus-score">{played ? <><Score value={match.homeScore} />–<Score value={match.awayScore} /></> : 'vs'}</strong>
        <span className="match-versus-team"><Crest team={sides.away} letter /><strong>{sides.away.name}</strong></span>
      </span>
      <span className="match-card-note">
        {live && lastGoal && players && `Last goal: ${publicName(players.get(lastGoal.playerId))}, ${lastGoal.minute}'`}
        {live && events && !lastGoal && 'No goals yet'}
        {match.status === 'finished' && (resultNote(match, sides) || formatKickOff(matchDate(match)))}
        {match.status === 'scheduled' && formatKickOff(matchDate(match))}
      </span>
    </Link>
  );
}

function SideMatch({ match, tournament }: CardProps) {
  const { home, away } = sidesOf(match, tournament);
  const played = match.status !== 'scheduled';
  return (
    <Link className={`match-side${match.status === 'live' ? ' match-side--live' : ''}`} to={`/matches/${match.id}`}>
      <span className="match-card-top">
        {match.status === 'live' ? <LiveTag>Live</LiveTag> : <span className="match-tag">{played ? 'Full time' : `Next, ${statusTag(match)}`}</span>}
        <span>{tournament?.name}</span>
      </span>
      <span className="match-side-teams">
        {[home, away].map((team) => (
          <span key={team.id}><Crest team={team} /><strong>{team.name}</strong>{played && <Score value={team.score} />}</span>
        ))}
      </span>
    </Link>
  );
}

function MatchRow({ match, tournament }: CardProps) {
  const sides = sidesOf(match, tournament);
  const played = match.status !== 'scheduled';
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
        </span>
      </Link>
    </li>
  );
}

export default function MatchesPage() {
  const matches = useMatches();
  const [params, setParams] = useSearchParams();
  const [now] = useState(() => new Date());
  const today = dayKey(now);

  const all = useMemo(() => (matches.data ?? []).filter((match) => match.status !== 'cancelled').sort((a, b) => timeOf(a) - timeOf(b)), [matches.data]);
  const live = all.filter((match) => match.status === 'live').reverse();
  const next = all.filter((match) => match.status === 'scheduled' && matchDate(match) && timeOf(match) >= now.getTime());
  const finished = all.filter((match) => match.status === 'finished').reverse();
  // Something to look at first, even when nothing is being played.
  const top = live.length > 0 ? [...live, ...next] : [...next, ...finished];
  const [featured, ...others] = top;
  const side = others.slice(0, 2);

  // Days with matches, and always today. Matches without a date come last.
  const days = [...new Set([today, ...all.map(dayOf)])].sort((a, b) => (a === NO_DATE ? 1 : b === NO_DATE ? -1 : a.localeCompare(b)));
  const busy = new Set(all.map(dayOf));
  const firstDay = busy.has(today) ? today
    : days.find((day) => day > today && day !== NO_DATE) ?? (busy.has(NO_DATE) ? NO_DATE : days.findLast((day) => busy.has(day))) ?? today;
  const askedDay = params.get('day');
  const day = askedDay && days.includes(askedDay) ? askedDay : firstDay;
  const show = filters.find(([id]) => id === params.get('show'))?.[0] ?? 'all';

  const shown = all.filter((match) => dayOf(match) === day && (show === 'all' || match.status === show));
  const groups = [...new Set(shown.map((match) => match.tournamentId))].map((id) => ({ id, matches: shown.filter((match) => match.tournamentId === id) }))
    // what is being played comes first
    .sort((a, b) => Number(b.matches.some((match) => match.status === 'live')) - Number(a.matches.some((match) => match.status === 'live')));
  const tournaments = useMatchTournaments([...top.slice(0, 3), ...shown].map((match) => match.tournamentId));
  useLiveMatches({
    tournamentIds: [...live, ...shown, ...next].map((match) => match.tournamentId),
    // the top match also shows its minute and last goal, which only its own room sends
    matchId: live[0]?.id,
  });

  const choose = (name: 'day' | 'show', value: string) => setParams((previous) => {
    previous.set(name, value);
    return previous;
  }, { replace: true, preventScrollReset: true });

  return (
    <div className="matches-page">
      <section className="match-band" aria-labelledby="matches-title">
        <div className="wrap match-band-inner">
          <div className="match-band-heading">
            <h1 id="matches-title">{live.length > 0 ? 'Live now' : 'Matches'}</h1>
            <p>Scores update by themselves. No account needed.</p>
          </div>
          {featured ? (
            <div className="match-top">
              <FeaturedMatch key={featured.id} match={featured} tournament={tournaments.get(featured.tournamentId)} />
              {side.length > 0 && (
                <div className="match-top-side">
                  {side.map((match) => <SideMatch key={match.id} match={match} tournament={tournaments.get(match.tournamentId)} />)}
                </div>
              )}
            </div>
          ) : (
            <div className="match-featured match-featured--empty match-pitch">
              <PitchLines />
              <p role="status">
                {matches.isPending ? 'Loading the matches…' : matches.isError ? 'The matches could not be loaded.'
                  : all.length > 0 ? 'The next matches have no date yet. Find them below.' : 'No matches yet. They appear here as soon as a tournament starts.'}
              </p>
              {matches.isError && <button type="button" className="button button--lime" onClick={() => void matches.refetch()}>Try again</button>}
            </div>
          )}
        </div>
      </section>

      {all.length > 0 && (
        <div className="wrap match-list">
          <div className="match-controls">
            <div className="match-days" role="group" aria-label="Day">
              {days.map((id) => {
                const date = id === NO_DATE ? null : new Date(`${id}T12:00`);
                return (
                  <button type="button" key={id} aria-pressed={id === day} onClick={() => choose('day', id)}>
                    <span>{date ? (id === today ? 'Today' : weekday.format(date)) : 'Date'}</span>
                    <strong>{date ? dayAndMonth.format(date) : 'TBC'}</strong>
                  </button>
                );
              })}
            </div>
            <div className="match-filters" role="group" aria-label="Show">
              {filters.map(([id, label]) => <button type="button" key={id} aria-pressed={id === show} onClick={() => choose('show', id)}>{label}</button>)}
            </div>
          </div>

          {groups.map(({ id, matches: items }) => {
            const tournament = tournaments.get(id);
            const rounds = [...new Set(items.map((match) => roundName(match, tournament)))].filter(Boolean);
            return (
              <section className="match-group" key={id} aria-labelledby={`tournament-${id}`}>
                <div className="match-group-heading"><h2 id={`tournament-${id}`}>{tournament?.name ?? 'Tournament'}</h2><span>{rounds.join(', ')}</span></div>
                <ul role="list">{items.map((match) => <MatchRow key={match.id} match={match} tournament={tournament} />)}</ul>
              </section>
            );
          })}
          {groups.length === 0 && (
            <div className="match-group match-none" role="status"><strong>No matches here</strong><p>Try another day, or show all matches.</p></div>
          )}
        </div>
      )}
    </div>
  );
}
