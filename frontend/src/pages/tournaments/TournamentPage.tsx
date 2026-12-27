import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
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
import { PageTabs, TabPanel } from '../../components/PageTabs';
import { useTab } from '../../components/tabState';
import type { Tab } from '../../components/tabState';
import { StandingsTable } from '../../components/tournaments/StandingsTable';
import { TournamentStats } from '../../components/tournaments/TournamentStats';
import '../../components/tournaments/tournaments.css';

type TourTab = 'overview' | 'matches' | 'bracket' | 'table' | 'statistics' | 'teams';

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
    <section className={`match-board match-pitch${t.coverUrl ? ' tour-board--cover' : ''}`} aria-labelledby="tournament-title">
      {/* the organizer's cover picture, darkened behind the name so the text stays readable */}
      {t.coverUrl && <img className="tour-cover" src={t.coverUrl} alt="" />}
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

function Standings({ rows, names }: { rows: readonly StandingRow[]; names: MatchTournament }) {
  return (
    <section className="match-panel" aria-labelledby="table-title">
      <h2 id="table-title">Table</h2>
      <StandingsTable rows={rows} teams={names.teams} />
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

type Round = Bracket['rounds'][number];
type RoundData = { names: MatchTournament; matches: Map<string, Match>; knockout: boolean; half: number };

function Fixtures({ round, data }: { round: Round; data: RoundData }) {
  return (
    <ul role="list">
      {round.fixtures.map((fixture) => {
        const match = matchOf(fixture, data.matches, data.knockout, data.half);
        return match ? <MatchRow key={fixture.id} match={match} tournament={data.names} caption={formatDay(matchDate(match))} />
          : <WaitingRow key={fixture.id} fixture={fixture} />;
      })}
    </ul>
  );
}

// The round being played: the first one with a match still to finish, else the last one.
function currentRound(bracket: Bracket): number {
  const index = bracket.rounds.findIndex((round) => round.fixtures.some((fixture) => !['finished', 'bye'].includes(fixture.status)));
  return index === -1 ? bracket.rounds.length - 1 : index;
}

// A knockout reads best whole: every round, side by side from tablet size.
function BracketRounds({ bracket, data }: { bracket: Bracket; data: RoundData }) {
  return (
    <section className="tour-rounds-section" aria-labelledby="rounds-title">
      <h2 id="rounds-title">Bracket</h2>
      <div className="tour-rounds tour-rounds--knockout">
        {bracket.rounds.map((round) => (
          <section className="match-group" key={round.round} aria-label={round.name}>
            <div className="match-group-heading"><h3>{round.name}</h3></div>
            <Fixtures round={round} data={data} />
          </section>
        ))}
      </div>
    </section>
  );
}

// A league, one round at a time, starting on the round being played.
function LeagueRounds({ bracket, data }: { bracket: Bracket; data: RoundData }) {
  const [index, setIndex] = useState(() => currentRound(bracket));
  const last = bracket.rounds.length - 1;
  const at = Math.min(index, last);
  const round = bracket.rounds[at];
  return (
    <section className="match-group" aria-labelledby="round-title">
      <div className="match-group-heading tour-round-picker">
        <h2 id="round-title" className="visually-hidden">Matches</h2>
        <button type="button" aria-label="Previous round" disabled={at === 0} onClick={() => setIndex(at - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
        <label className="visually-hidden" htmlFor="round-choice">Round</label>
        <select id="round-choice" value={at} onChange={(event) => setIndex(Number(event.target.value))}>
          {bracket.rounds.map((item, position) => <option key={item.round} value={position}>{item.name}</option>)}
        </select>
        <button type="button" aria-label="Next round" disabled={at === last} onClick={() => setIndex(at + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      <Fixtures round={round} data={data} />
    </section>
  );
}

// The first tab: what is happening now, the latest results and where the teams stand.
function Overview({ top, live, next, finished, standings, bracket, data, onTab }: {
  top: Match[];
  live: Match[];
  next: Match[];
  finished: Match[];
  standings: readonly StandingRow[] | undefined;
  bracket: Bracket | undefined;
  data: RoundData;
  onTab: (tab: TourTab) => void;
}) {
  const latest = finished.slice(0, 4);
  const round = bracket && bracket.rounds.length > 0 ? bracket.rounds[currentRound(bracket)] : undefined;
  const more = (label: string, tab: TourTab) => (
    <button type="button" className="tour-more" onClick={() => onTab(tab)}>{label}<ArrowRight size={15} aria-hidden="true" /></button>
  );
  return (
    <div className="tour-overview">
      <div className="tour-overview-main">
        {top.length > 0 && (
          <section className="match-group" aria-labelledby="now-title">
            <div className="match-group-heading"><h2 id="now-title">{live.length === 0 ? 'Next matches' : next.length === 0 ? 'Live now' : 'Live and next'}</h2></div>
            <ul role="list">{top.map((match) => <MatchRow key={match.id} match={match} tournament={data.names} caption={formatDay(matchDate(match))} />)}</ul>
          </section>
        )}
        <section className="match-group" aria-labelledby="latest-title">
          <div className="match-group-heading"><h2 id="latest-title">Latest results</h2>{more(data.knockout ? 'Bracket' : 'All matches', data.knockout ? 'bracket' : 'matches')}</div>
          {latest.length === 0 ? <p className="tour-empty">No match has been played yet.</p>
            : <ul role="list">{latest.map((match) => <MatchRow key={match.id} match={match} tournament={data.names} caption={formatDay(matchDate(match))} />)}</ul>}
        </section>
      </div>
      <div className="tour-overview-side">
        {!data.knockout && standings && (
          <section className="match-panel" aria-labelledby="mini-table-title">
            <div className="tour-section-head"><h2 id="mini-table-title">Table</h2>{more('Full table', 'table')}</div>
            <StandingsTable rows={standings} teams={data.names.teams} limit={5} />
          </section>
        )}
        {data.knockout && round && (
          <section className="match-group" aria-labelledby="round-now-title">
            <div className="match-group-heading"><h2 id="round-now-title">{round.name}</h2>{more('Full bracket', 'bracket')}</div>
            <Fixtures round={round} data={data} />
          </section>
        )}
      </div>
    </div>
  );
}

const teamNotes = { approved: '', forming: 'Looking for players', pending: 'Waiting for approval', rejected: '' } as const;

function Teams({ teams, started }: { teams: readonly TeamSummary[]; started: boolean }) {
  const shown = teams.filter((team) => team.status === 'approved' || (!started && team.status !== 'rejected'))
    .sort((a, b) => Number(b.status === 'approved') - Number(a.status === 'approved') || a.name.localeCompare(b.name));
  return (
    <section className="match-panel" aria-labelledby="teams-title">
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

  const approved = teams.data?.filter((team) => team.status === 'approved').length;
  const tabs: Tab<TourTab>[] = started ? [
    { id: 'overview', label: 'Overview' },
    knockout ? { id: 'bracket', label: 'Bracket' } : { id: 'matches', label: 'Matches' },
    ...(knockout ? [] : [{ id: 'table' as const, label: 'Table' }]),
    { id: 'statistics', label: 'Statistics' },
    { id: 'teams', label: 'Teams', count: approved },
  ] : [];
  const [tab, setTab] = useTab(tabs, 'overview');
  const [now] = useState(() => new Date());
  const matches = useMemo(() => new Map(played.data?.map((match) => [match.id, match])), [played.data]);
  const { live, next, finished } = useMemo(() => sortMatches(played.data ?? [], now), [played.data, now]);

  if (tournament.isPending) return <PageStatus title="Tournament" message="Loading the tournament…" loading />;
  if (!t) {
    return [400, 404].includes(apiStatus(tournament.error) ?? 0)
      ? <PageStatus title="Tournament not found" message="This tournament does not exist." />
      : <PageStatus title="Tournament unavailable" message="The tournament could not be loaded. Please try again later." />;
  }

  const names = matchTournamentFrom(t, bracket.data);
  const top = t.status === 'in_progress' ? [...live, ...next].slice(0, Math.max(TOP_MATCHES, live.length)) : [];
  const champion = teams.data?.find((team) => team.id === t.winnerTeamId);
  const data: RoundData = { names, matches, knockout, half: t.halfDurationMinutes ?? 45 };
  const roundsState = started && bracket.isPending ? <p role="status" className="tour-empty">Loading the matches…</p>
    : bracket.isError ? (
      <div className="match-group match-none" role="status">
        <strong>The matches could not be loaded</strong>
        <p><button type="button" className="button match-outline" onClick={() => void bracket.refetch()}>Try again</button></p>
      </div>
    ) : null;

  return (
    <div className="matches-page">
      <Band tournament={t} live={live.length > 0 && t.status === 'in_progress'} champion={champion} />
      {!started ? (
        <div className="wrap match-list">
          {t.status !== 'cancelled' && (
            <div className="match-group match-none">
              <strong>{knockout ? 'The bracket comes at the start' : 'The matches come at the start'}</strong>
              <p>The organizer draws the matches when the tournament starts.</p>
            </div>
          )}
          {teams.data && <Teams teams={teams.data} started={started} />}
        </div>
      ) : (
        <>
          <PageTabs tabs={tabs} active={tab} onSelect={setTab} label="Tournament" idPrefix="tournament" />
          <TabPanel idPrefix="tournament" active={tab} className="wrap match-list tour-tab">
            {tab === 'overview' && (
              <Overview top={top} live={live} next={next} finished={finished} standings={standings.data} bracket={bracket.data} data={data} onTab={setTab} />
            )}
            {(tab === 'matches' || tab === 'bracket') && (roundsState ?? (bracket.data && bracket.data.rounds.length > 0
              ? (knockout ? <BracketRounds bracket={bracket.data} data={data} /> : <LeagueRounds bracket={bracket.data} data={data} />)
              : <p className="tour-empty">No matches yet.</p>))}
            {tab === 'table' && (standings.data ? <Standings rows={standings.data} names={names} />
              : standings.isError ? <p className="tour-empty">The table could not be loaded.</p> : <p role="status" className="tour-empty">Loading the table…</p>)}
            {tab === 'statistics' && <TournamentStats tournamentId={t.id} />}
            {tab === 'teams' && teams.data && <Teams teams={teams.data} started={started} />}
          </TabPanel>
        </>
      )}
    </div>
  );
}
