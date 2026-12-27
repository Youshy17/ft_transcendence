import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, PencilLine, Play, Radio } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { useCanRunMatches, useTournament } from '../../api/competitionQueries';
import { apiStatus } from '../../api/errors';
import { useCanManage } from '../../api/queryHelpers';
import { useMatch, useMatchEvents, useMatchLineups, useMatchPlayers, useMatchTournaments } from '../../api/matchQueries';
import type { MatchTournament } from '../../api/matchQueries';
import { useLiveMatches } from '../../api/matchSocket';
import type { Lineup, Match, MatchEvent } from '../../api/matchTypes';
import { usePublicStandings } from '../../api/tournamentQueries';
import { publicName } from '../../api/userQueries';
import type { PublicUser } from '../../api/userTypes';
import {
  formatKickOff, formatTime, isSecondYellow, marksOf, matchDate, resultNote, roundName, scorersOf, sidesOf, statusTag,
} from '../../components/matches/matchModel';
import type { PlayerMarks, Side, Sides } from '../../components/matches/matchModel';
import { useMinuteTicks, watcherMinute } from '../../components/matches/matchClock';
import { Crest, LiveTag, PitchLines, Score } from '../../components/matches/MatchParts';
import { PageStatus } from '../../components/PageStatus';
import { PageTabs, TabPanel } from '../../components/PageTabs';
import { useTab } from '../../components/tabState';
import type { Tab } from '../../components/tabState';
import { PlayerPicture } from '../../components/PlayerPicture';
import { profilePath } from '../../components/profilePath';
import { StandingsTable } from '../../components/tournaments/StandingsTable';

const BANNER_MS = 4_500;
type NameOf = (id: string) => string;
type UserOf = (id: string) => PublicUser | undefined;
type MatchTab = 'summary' | 'lineups' | 'table';

function BallIcon({ label }: { label: string }) {
  return (
    <svg className="match-icon" viewBox="0 0 26 26" role="img" aria-label={label}>
      <circle cx="13" cy="13" r="11.5" fill="#fff" stroke="#172019" strokeWidth="1.8" />
      <path d="M13 8L17.8 11.5L16 17H10L8.2 11.5Z" fill="#172019" />
      <path d="M13 8V2M17.8 11.5L23.5 9.5M16 17L19.5 22M10 17L6.5 22M8.2 11.5L2.5 9.5" stroke="#172019" strokeWidth="1.6" />
    </svg>
  );
}

function CardIcon({ red = false }: { red?: boolean }) {
  return (
    <svg className="match-icon match-icon--card" viewBox="0 0 14 20" role="img" aria-label={red ? 'Red card' : 'Yellow card'}>
      <rect x="0.5" y="0.5" width="13" height="19" rx="2" fill={red ? '#c62828' : '#f2c400'} stroke={red ? '#8e1c1c' : '#8a6f00'} />
    </svg>
  );
}

function EventIcon({ event }: { event: MatchEvent }) {
  if (event.type === 'goal') return <BallIcon label={event.ownGoal ? 'Own goal' : 'Goal'} />;
  if (event.type === 'card') return <CardIcon red={event.card === 'red'} />;
  return <span className="match-swap" role="img" aria-label="Substitution"><ArrowUp size={17} aria-hidden="true" /><ArrowDown size={17} aria-hidden="true" /></span>;
}

function eventText(event: MatchEvent, events: readonly MatchEvent[], nameOf: NameOf): { who: string; detail: string } {
  if (event.type === 'substitution') return { who: nameOf(event.playerInId ?? ''), detail: `For ${nameOf(event.playerId)}` };
  if (event.type === 'card') return { who: nameOf(event.playerId), detail: event.card === 'red' ? 'Red card' : isSecondYellow(events, event) ? 'Second yellow card, sent off' : 'Yellow card' };
  const detail = event.ownGoal ? 'Own goal' : event.assistPlayerId ? `Assist: ${nameOf(event.assistPlayerId)}` : 'Goal';
  return { who: nameOf(event.playerId), detail };
}

function Scorers({ events, team, nameOf }: { events: readonly MatchEvent[]; team: Side; nameOf: NameOf }) {
  return (
    <ul role="list">
      {scorersOf(events, team.id).map((scorer) => (
        <li key={`${scorer.playerId}${scorer.ownGoal}`}>
          {nameOf(scorer.playerId)}{scorer.ownGoal && ' (own goal)'} {scorer.minutes.map((minute) => `${minute}'`).join(', ')}
        </li>
      ))}
    </ul>
  );
}

// For an admin, the tournament's organizer or one of its moderators: the way into the match screen. Once it is
// finished, an admin or the organizer who created the tournament can correct it there.
function RunMatchLink({ match }: { match: Match }) {
  // read only for a signed-in visitor
  const tournament = useTournament(match.tournamentId);
  const canRun = useCanRunMatches(tournament.data);
  const canCorrect = useCanManage(tournament.data) && tournament.data?.status !== 'cancelled';
  if (match.status === 'finished' && canCorrect) {
    return (
      <Link className="button button--lime match-run" to={`/account/matches/${match.id}/control?correct`}>
        <PencilLine size={16} aria-hidden="true" />Correct result
      </Link>
    );
  }
  if (!canRun || (match.status !== 'scheduled' && match.status !== 'live')) return null;
  const Icon = match.status === 'live' ? Radio : Play;
  return (
    <Link className="button button--lime match-run" to={`/account/matches/${match.id}/control`}>
      <Icon size={16} aria-hidden="true" />{match.status === 'live' ? 'Run live match' : 'Run this match'}
    </Link>
  );
}

function Scoreboard({ match, sides, tournament, events, nameOf, goal }: {
  match: Match; sides: Sides; tournament: MatchTournament | undefined; events: readonly MatchEvent[]; nameOf: NameOf; goal: MatchEvent | null;
}) {
  const played = match.status === 'live' || match.status === 'finished';
  const note = resultNote(match, sides);
  const scorer = goal && sides[goal.teamId === sides.home.id ? 'home' : 'away'];
  // the clock runs from the kick-off, by itself: it does not wait for an event
  const now = useMinuteTicks(match.status === 'live' && match.startedAt ? Date.parse(match.startedAt) : null);
  return (
    <section className="match-board match-pitch" aria-label="Score">
      <PitchLines />
      <div className="match-goal" aria-live="polite">
        {goal && scorer && <p key={goal.id}>Goal! {scorer.name}, {nameOf(goal.playerId)} {goal.minute}'</p>}
      </div>
      <div className="wrap match-board-inner">
        <div className="match-board-top">
          <Link className="match-back" to="/matches"><ArrowLeft size={16} aria-hidden="true" />All matches</Link>
          <RunMatchLink match={match} />
        </div>
        <p className="match-board-meta">
          {match.status === 'live' ? <LiveTag>{statusTag(match, watcherMinute(match, now))}</LiveTag>
            : <span className="match-tag">{{ finished: 'Full time', cancelled: 'Cancelled', scheduled: 'Not started' }[match.status]}</span>}
          <span><Link to={`/tournaments/${match.tournamentId}`}>{tournament?.name ?? 'Tournament'}</Link>{match.round !== null && `, ${roundName(match, tournament)}`}</span>
        </p>
        <h1 className="match-versus match-versus--large">
          <span className="match-versus-team"><Crest team={sides.home} letter /><span>{sides.home.name}</span></span>
          <span className="match-versus-score">{played ? <><Score value={match.homeScore} />–<Score value={match.awayScore} /></> : 'vs'}</span>
          <span className="match-versus-team"><Crest team={sides.away} letter /><span>{sides.away.name}</span></span>
        </h1>
        {(note || !played) && <p className="match-board-note">{note || formatKickOff(matchDate(match))}</p>}
        {match.status === 'finished' && match.correctedAt && (
          <p className="match-board-corrected">
            <PencilLine size={14} aria-hidden="true" />
            <span>Result corrected{match.correctionReason ? `: ${match.correctionReason}` : ''}</span>
          </p>
        )}
        {match.homeScore + match.awayScore > 0 && (
          <div className="match-scorers">
            <Scorers events={events} team={sides.home} nameOf={nameOf} /><Scorers events={events} team={sides.away} nameOf={nameOf} />
          </div>
        )}
      </div>
    </section>
  );
}

function Timeline({ match, sides, events, nameOf, freshId }: {
  match: Match; sides: Sides; events: readonly MatchEvent[]; nameOf: NameOf; freshId: string | null;
}) {
  return (
    <section className="match-panel match-timeline" aria-labelledby="timeline-title">
      <h2 id="timeline-title">Timeline</h2>
      {events.length > 0 && (
        <ol role="list">
          {/* the latest first, so that a goal appears at the top */}
          {events.toReversed().map((event) => {
            const { who, detail } = eventText(event, events, nameOf);
            const home = event.teamId === sides.home.id;
            return (
              <li key={event.id} data-side={home ? 'home' : 'away'} data-fresh={event.id === freshId || undefined}>
                <span className="match-minute" data-goal={event.type === 'goal' || undefined}>{event.minute}'</span>
                <div>
                  <EventIcon event={event} />
                  <p><strong><Link to={profilePath(event.type === 'substitution' ? event.playerInId ?? event.playerId : event.playerId)}>{who}</Link></strong><span>{detail}</span><span className="visually-hidden">, {(home ? sides.home : sides.away).name}</span></p>
                  <span className="match-timeline-crest" aria-hidden="true"><Crest team={home ? sides.home : sides.away} /></span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <p className="match-panel-note">
        {match.startedAt ? `${events.length === 0 ? 'No goals, cards or substitutions yet. ' : ''}Kick-off ${formatTime(new Date(match.startedAt))}`
          : match.status === 'cancelled' ? 'This match was not played.' : 'Goals, cards and substitutions appear here once the match starts.'}
      </p>
    </section>
  );
}

function PlayerRow({ id, name, user, color, marks }: { id: string; name: string; user: PublicUser | undefined; color: string; marks: PlayerMarks | undefined }) {
  return (
    <li>
      <Link className="match-player" to={profilePath(id)}><PlayerPicture user={user} name={name} color={color} />{name}</Link>
      {marks && (
        <span className="match-marks">
          {marks.goals > 0 && <><BallIcon label="Goals:" />{marks.goals > 1 && marks.goals}{marks.goals === 1 && <span className="visually-hidden">1</span>}</>}
          {Array.from({ length: marks.yellow }, (_, index) => <CardIcon key={index} />)}
          {marks.red && <CardIcon red />}
          {marks.on !== undefined && <span data-move="on">On {marks.on}'</span>}
          {marks.off !== undefined && <span data-move="off">Off {marks.off}'</span>}
        </span>
      )}
    </li>
  );
}

function TeamLineup({ team, lineup, marks, nameOf, userOf }: { team: Side; lineup: Lineup; marks: Map<string, PlayerMarks>; nameOf: NameOf; userOf: UserOf }) {
  const list = (ids: string[]) => (
    <ul role="list">
      {ids.map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name))
        .map(({ id, name }) => <PlayerRow key={id} id={id} name={name} user={userOf(id)} color={team.color} marks={marks.get(id)} />)}
    </ul>
  );
  return (
    <div>
      <h3 style={{ background: team.color }}><Crest team={team} letter />{team.name}</h3>
      {lineup.starters.length === 0 ? <p>Not announced yet.</p> : <><h4>Starting</h4>{list(lineup.starters)}</>}
      {lineup.bench.length > 0 && <><h4>Bench</h4>{list(lineup.bench)}</>}
    </div>
  );
}

const infoDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// The facts of a match, like the details box of the score sites.
function MatchInfo({ match, sides, tournament, onTable }: { match: Match; sides: Sides; tournament: MatchTournament | undefined; onTable: () => void }) {
  const date = matchDate(match);
  const note = resultNote(match, sides);
  const facts: [string, ReactNode][] = [
    ['Tournament', <Link key="t" to={`/tournaments/${match.tournamentId}`}>{tournament?.name ?? 'Tournament'}</Link>],
    ...(match.round !== null ? [['Round', roundName(match, tournament)] as [string, ReactNode]] : []),
    ['Date', date ? infoDate.format(date) : 'To be confirmed'],
    [match.startedAt ? 'Kick-off' : 'Planned kick-off', date ? formatTime(date) : 'To be confirmed'],
    ['Format', match.knockout ? 'Knockout: the winner goes through' : 'League: every match counts for the table'],
    ['Match length', `2 × ${match.halfDurationMinutes || 45} min`],
    ...(note ? [['Result', note] as [string, ReactNode]] : []),
  ];
  return (
    <section className="match-panel match-info" aria-labelledby="match-info-title">
      <h2 id="match-info-title">Match info</h2>
      <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {match.knockout
        ? <Link className="button match-outline" to={`/tournaments/${match.tournamentId}?tab=bracket`}>See the bracket<ArrowRight size={16} aria-hidden="true" /></Link>
        : <button type="button" className="button match-outline" onClick={onTable}>See the table<ArrowRight size={16} aria-hidden="true" /></button>}
    </section>
  );
}

export default function MatchPage() {
  const { matchId = '' } = useParams();
  const match = useMatch(matchId);
  const events = useMatchEvents(match.data && matchId).data ?? [];
  const lineups = useMatchLineups(match.data && matchId).data;
  const tournament = useMatchTournaments(match.data ? [match.data.tournamentId] : []).get(match.data?.tournamentId ?? '');
  const players = useMatchPlayers([
    ...(lineups ? [lineups.home, lineups.away].flatMap((lineup) => [...lineup.starters, ...lineup.bench]) : []),
    ...events.flatMap((event) => [event.playerId, event.assistPlayerId, event.playerInId]).filter((id) => id !== null),
  ]);
  const league = match.data ? !match.data.knockout : false;
  const tabs: Tab<MatchTab>[] = [{ id: 'summary', label: 'Summary' }, { id: 'lineups', label: 'Lineups' }, ...(league ? [{ id: 'table' as const, label: 'Table' }] : [])];
  const [tab, setTab] = useTab(tabs, 'summary');
  const standings = usePublicStandings(league ? match.data?.tournamentId : undefined);
  const [goal, setGoal] = useState<MatchEvent | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);

  useLiveMatches({
    matchId: match.data && matchId,
    onEvent: (event) => {
      setFreshId(event.id);
      if (event.type === 'goal') setGoal(event);
    },
  });
  useEffect(() => {
    if (!goal) return;
    const timer = window.setTimeout(() => setGoal(null), BANNER_MS);
    return () => window.clearTimeout(timer);
  }, [goal]);

  if (match.isPending) return <PageStatus title="Match" message="Loading the match…" loading />;
  if (!match.data) {
    const unknown = [400, 404].includes(apiStatus(match.error) ?? 0);
    return unknown ? <PageStatus title="Match not found" message="This match does not exist." />
      : <PageStatus title="Match unavailable" message="The match could not be loaded. Please try again later." />;
  }

  const sides = sidesOf(match.data, tournament);
  const nameOf: NameOf = (id) => publicName(players.data?.get(id), players.isPending ? '…' : 'Unknown player');
  const userOf: UserOf = (id) => players.data?.get(id);
  const marks = marksOf(events);
  const current = match.data;

  return (
    <div className="matches-page">
      <Scoreboard match={current} sides={sides} tournament={tournament} events={events} nameOf={nameOf} goal={goal} />
      <PageTabs tabs={tabs} active={tab} onSelect={setTab} label="Match" idPrefix="match" />
      <TabPanel idPrefix="match" active={tab} className="wrap match-tab">
        {tab === 'summary' && (
          <div className="match-summary">
            <Timeline match={current} sides={sides} events={events} nameOf={nameOf} freshId={freshId} />
            <MatchInfo match={current} sides={sides} tournament={tournament} onTable={() => setTab('table')} />
          </div>
        )}
        {tab === 'lineups' && (
          <section className="match-panel" aria-labelledby="lineups-title">
            <h2 id="lineups-title">Lineups</h2>
            {lineups ? (
              <div className="match-lineups">
                <TeamLineup team={sides.home} lineup={lineups.home} marks={marks} nameOf={nameOf} userOf={userOf} />
                <TeamLineup team={sides.away} lineup={lineups.away} marks={marks} nameOf={nameOf} userOf={userOf} />
              </div>
            ) : <p role="status">Loading the lineups…</p>}
          </section>
        )}
        {tab === 'table' && (
          <section className="match-panel" aria-labelledby="match-table-title">
            <div className="tour-section-head">
              <h2 id="match-table-title">Table</h2>
              <Link to={`/tournaments/${current.tournamentId}?tab=table`}>{tournament?.name ?? 'Tournament'}<ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            {standings.data ? <StandingsTable rows={standings.data} teams={tournament?.teams} highlight={[current.homeTeamId, current.awayTeamId]} />
              : standings.isError ? <p>The table could not be loaded.</p> : <p role="status">Loading the table…</p>}
          </section>
        )}
      </TabPanel>
    </div>
  );
}
