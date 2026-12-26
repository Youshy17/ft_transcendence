import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import type { Bracket, Fixture, StandingRow, TeamSummary, Tournament } from '../../api/competitionTypes';
import { apiStatus } from '../../api/errors';
import { matchTournamentFrom, useTournamentMatches } from '../../api/matchQueries';
import type { MatchTournament } from '../../api/matchQueries';
import { useLiveMatches } from '../../api/matchSocket';
import type { Match } from '../../api/matchTypes';
import { tournamentKey, usePublicBracket, usePublicStandings, usePublicTeams, usePublicTournament } from '../../api/tournamentQueries';
import { formatDate, formatLabels, matchLength, tournamentStatusLabels, whoCanPlay } from '../../components/dashboard/dashboardModel';
import { crestOf, formatDay, matchDate, sortMatches } from '../../components/matches/matchModel';
import { Crest, LiveTag, PitchLines } from '../../components/matches/MatchParts';
import { MatchRow } from '../../components/matches/MatchRow';
import { PageStatus } from '../../components/PageStatus';
import { TournamentStats } from '../../components/tournaments/TournamentStats';
import '../../components/tournaments/tournaments.css';

// competition-service hears about a result a moment after match-service
const RESULT_DELAY_MS = 2_000;
const TOP_MATCHES = 3;
const statusLabels = { ...tournamentStatusLabels, completed: 'Finished' };

// A match knows more than its fixture (the live score). Without one, like for a result entered by hand, the fixture is enough.
function matchOf(fixture: Fixture, matches: Map<string, Match>, knockout: boolean, halfDurationMinutes: number): Match | null {
  const match = matches.get(fixture.id);
  const { homeTeamId, awayTeamId, status } = fixture;
  if (match && !(status === 'finished' && match.status !== 'finished')) return match;
  if (!homeTeamId || !awayTeamId || status === 'waiting' || status === 'bye') return null;
  return {
    id: fixture.id, tournamentId: fixture.tournamentId, round: fixture.round, knockout, halfDurationMinutes, homeTeamId, awayTeamId, status,
    scheduledAt: fixture.scheduledAt, startedAt: match?.startedAt ?? null, finishedAt: null,
    homeScore: fixture.homeScore ?? 0, awayScore: fixture.awayScore ?? 0, decidedBy: fixture.decidedBy,
    penaltiesHome: match?.penaltiesHome ?? null, penaltiesAway: match?.penaltiesAway ?? null, winnerTeamId: fixture.winnerTeamId,
    awarded: fixture.awarded ?? false, correctedAt: fixture.correctedAt ?? null, correctedById: null, correctionReason: null,
  };
}

function Band({ tournament, live, champion }: { tournament: Tournament; live: boolean; champion: TeamSummary | undefined }) {
  const t = tournament;
  const facts: [string, string][] = [
    ['Format', formatLabels[t.format]],
    ['Who can play', whoCanPlay[t.gender]],
    [t.startedAt ? 'Started' : 'Starts', formatDate(t.startDate)],
    ...(t.endDate ? [['Ends', formatDate(t.endDate)] as [string, string]] : []),
    ...(t.registrationOpen ? [['Register before', formatDate(t.registrationDeadline)] as [string, string]] : []),
    ['Teams', t.startedAt ? String(t.teams.approved) : `${t.teams.approved} of ${t.maxTeams}`],
    ['Players per team', t.minPlayersPerTeam === t.maxPlayersPerTeam ? String(t.maxPlayersPerTeam) : `${t.minPlayersPerTeam} to ${t.maxPlayersPerTeam}`],
    ...(t.halfDurationMinutes ? [['Match length', matchLength(t.halfDurationMinutes)] as [string, string]] : []),
  ];
  return (
    <section className="match-board match-pitch" aria-labelledby="tournament-title">
      <PitchLines />
      <div className="wrap match-board-inner">
        <Link className="match-back" to="/tournaments"><ArrowLeft size={16} aria-hidden="true" />All tournaments</Link>
        <div className="tour-title">
          {live ? <LiveTag>Live now</LiveTag>
            : <span className="match-tag">{t.status === 'registration_open' && !t.registrationOpen ? statusLabels.registration_closed : statusLabels[t.status]}</span>}
          <h1 id="tournament-title">{t.name}</h1>
          {t.description && <p>{t.description}</p>}
        </div>
        {champion && (
          <p className="tour-champion"><Crest team={crestOf(champion)} letter /><span>Champion<strong>{champion.name}</strong></span></p>
        )}
        <dl className="tour-facts">
          {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
        {t.registrationOpen && (
          <div className="tour-join">
            <Link className="button button--lime" to={`/account/tournaments/${t.id}`}>Join with your team</Link>
            <p>Create a team, or ask to join one.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function Standings({ rows }: { rows: readonly StandingRow[] }) {
  return (
    <section className="match-panel" id="table" aria-labelledby="table-title">
      <h2 id="table-title">Table</h2>
      <div className="tour-table">
        <table>
          <thead>
            <tr>
              <th scope="col"><abbr title="Position">#</abbr></th><th scope="col">Team</th>
              {[['P', 'Played'], ['W', 'Won'], ['D', 'Drawn'], ['L', 'Lost'], ['GD', 'Goal difference'], ['Pts', 'Points']]
                .map(([short, long]) => <th scope="col" key={short}><abbr title={long}>{short}</abbr></th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.teamId}>
                <td>{row.rank}</td>
                <th scope="row"><span><Crest team={crestOf({ id: row.teamId, name: row.teamName, logoUrl: null })} />{row.teamName}</span></th>
                <td>{row.played}</td><td>{row.won}</td><td>{row.drawn}</td><td>{row.lost}</td>
                <td>{row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}</td><td><strong>{row.points}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// A match whose teams are not both known yet, or a team that skips the round
function WaitingRow({ fixture }: { fixture: Fixture }) {
  const bye = fixture.status === 'bye';
  const teams = bye ? [fixture.homeTeam ?? fixture.awayTeam] : [fixture.homeTeam, fixture.awayTeam];
  return (
    <li>
      <div className="match-row match-row--waiting">
        <span className="match-row-tag">{bye ? 'Bye' : 'TBC'}</span>
        <span className="match-row-teams">
          {teams.map((team, index) => <span key={index}>{team && <Crest team={crestOf(team)} />}<span>{team?.name ?? 'To be decided'}</span></span>)}
          {bye ? <small>Goes straight to the next round</small> : fixture.scheduledAt && <small>{formatDay(new Date(fixture.scheduledAt))}</small>}
        </span>
      </div>
    </li>
  );
}

function Rounds({ bracket, names, matches, knockout, half }: {
  bracket: Bracket; names: MatchTournament; matches: Map<string, Match>; knockout: boolean; half: number;
}) {
  return (
    <section className="tour-rounds-section" id="matches" aria-labelledby="rounds-title">
      <h2 id="rounds-title">{knockout ? 'Bracket' : 'All matches'}</h2>
      <div className={knockout ? 'tour-rounds tour-rounds--knockout' : 'tour-rounds'}>
        {bracket.rounds.map((round) => (
          <section className="match-group" key={round.round} aria-label={round.name}>
            <div className="match-group-heading"><h3>{round.name}</h3></div>
            <ul role="list">
              {round.fixtures.map((fixture) => {
                const match = matchOf(fixture, matches, knockout, half);
                return match ? <MatchRow key={fixture.id} match={match} tournament={names} caption={formatDay(matchDate(match))} />
                  : <WaitingRow key={fixture.id} fixture={fixture} />;
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

const teamNotes = { approved: '', forming: 'Looking for players', pending: 'Waiting for approval', rejected: '' } as const;

function Teams({ teams, started }: { teams: readonly TeamSummary[]; started: boolean }) {
  const shown = teams.filter((team) => team.status === 'approved' || (!started && team.status !== 'rejected'))
    .sort((a, b) => Number(b.status === 'approved') - Number(a.status === 'approved') || a.name.localeCompare(b.name));
  return (
    <section className="match-panel" id="teams" aria-labelledby="teams-title">
      <div className="tour-section-head">
        <h2 id="teams-title">Teams</h2>
        {shown.length > 0 && <span>{shown.length} {shown.length === 1 ? 'team' : 'teams'}</span>}
      </div>
      {shown.length === 0 ? (
        <div className="tour-stats-note">
          <p><strong>No teams yet.</strong></p>
          <p>{started ? 'No team took part.' : 'Teams show up here as soon as they register.'}</p>
        </div>
      ) : (
        <ul className="tour-teams" role="list">
          {shown.map((team) => (
            <li key={team.id}>
              <Crest team={crestOf(team)} letter />
              <span><strong>{team.name}</strong>
                <small>{team.memberCount} {team.memberCount === 1 ? 'player' : 'players'}{teamNotes[team.status] && `, ${teamNotes[team.status].toLowerCase()}`}</small></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function TournamentPage() {
  const { tournamentId = '' } = useParams();
  const queryClient = useQueryClient();
  const tournament = usePublicTournament(tournamentId);
  const t = tournament.data;
  const started = !!t?.startedAt;
  const knockout = t?.format === 'single_elimination';
  const teams = usePublicTeams(t?.id);
  const bracket = usePublicBracket(started ? t.id : undefined);
  const standings = usePublicStandings(started && !knockout ? t.id : undefined);
  const played = useTournamentMatches(started ? t.id : undefined);
  useLiveMatches({ tournamentIds: t?.status === 'in_progress' ? [t.id] : [] });

  // A result changes the table, the next round and sometimes the whole tournament.
  const finishedCount = played.data?.filter((match) => match.status === 'finished').length;
  const [seenCount, setSeenCount] = useState(finishedCount);
  useEffect(() => {
    if (finishedCount === seenCount) return;
    const timer = window.setTimeout(() => {
      setSeenCount(finishedCount);
      if (seenCount !== undefined) void queryClient.invalidateQueries({ queryKey: tournamentKey(tournamentId) });
    }, RESULT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [finishedCount, seenCount, queryClient, tournamentId]);

  const [now] = useState(() => new Date());
  const matches = useMemo(() => new Map(played.data?.map((match) => [match.id, match])), [played.data]);
  const { live, next } = useMemo(() => sortMatches(played.data ?? [], now), [played.data, now]);

  if (tournament.isPending) return <PageStatus title="Tournament" message="Loading the tournament…" loading />;
  if (!t) {
    return [400, 404].includes(apiStatus(tournament.error) ?? 0)
      ? <PageStatus title="Tournament not found" message="This tournament does not exist." />
      : <PageStatus title="Tournament unavailable" message="The tournament could not be loaded. Please try again later." />;
  }

  const names = matchTournamentFrom(t, bracket.data);
  const top = t.status === 'in_progress' ? [...live, ...next].slice(0, Math.max(TOP_MATCHES, live.length)) : [];
  const champion = teams.data?.find((team) => team.id === t.winnerTeamId);
  const hasRounds = !!bracket.data && bracket.data.rounds.length > 0;
  // the page's sections in the order they appear, for the jump bar
  const jumps = ([
    [!!standings.data, 'table', 'Table'],
    [started && !knockout, 'statistics', 'Statistics'],
    [hasRounds, 'matches', knockout ? 'Bracket' : 'Matches'],
    [started && knockout, 'statistics', 'Statistics'],
    [!!teams.data, 'teams', 'Teams'],
  ] as const).filter(([shown]) => shown).map(([, id, label]) => [id, label] as const);

  return (
    <div className="matches-page">
      <Band tournament={t} live={live.length > 0 && t.status === 'in_progress'} champion={champion} />
      <div className="wrap match-list">
        {top.length > 0 && (
          <section className="match-group" aria-labelledby="now-title">
            <div className="match-group-heading"><h2 id="now-title">{live.length === 0 ? 'Next matches' : next.length === 0 ? 'Live now' : 'Live and next'}</h2></div>
            <ul role="list">{top.map((match) => <MatchRow key={match.id} match={match} tournament={names} caption={formatDay(matchDate(match))} />)}</ul>
          </section>
        )}
        {jumps.length > 1 && (
          <nav className="tour-jump" aria-label="On this page">
            {jumps.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>
        )}
        {standings.data && <Standings rows={standings.data} />}
        {started && !knockout && <TournamentStats tournamentId={t.id} />}
        {hasRounds && bracket.data && <Rounds bracket={bracket.data} names={names} matches={matches} knockout={knockout} half={t.halfDurationMinutes ?? 45} />}
        {started && knockout && <TournamentStats tournamentId={t.id} />}
        {started && bracket.isPending && <p role="status">Loading the matches…</p>}
        {bracket.isError && (
          <div className="match-group match-none" role="status">
            <strong>The matches could not be loaded</strong>
            <p><button type="button" className="button match-outline" onClick={() => void bracket.refetch()}>Try again</button></p>
          </div>
        )}
        {!started && t.status !== 'cancelled' && (
          <div className="match-group match-none">
            <strong>{knockout ? 'The bracket comes at the start' : 'The matches come at the start'}</strong>
            <p>The organizer draws the matches when the tournament starts.</p>
          </div>
        )}
        {teams.data && <Teams teams={teams.data} started={started} />}
      </div>
    </div>
  );
}
