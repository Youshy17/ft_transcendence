import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, PenLine, UserCheck, UserPlus } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { apiErrorText, apiStatus } from '../../api/errors';
import { useMatchDetails, useMatchTournaments, useTeamMatches } from '../../api/matchQueries';
import type { MatchTournament } from '../../api/matchQueries';
import type { Match } from '../../api/matchTypes';
import { usePlayerStats } from '../../api/statsQueries';
import type { Counters } from '../../api/statsTypes';
import { isDefaultAvatar, isUserId, publicName, useFriendAction, useFriends, usePublicPlayer, usePublicProfile, useRelationship } from '../../api/userQueries';
import type { PublicPlayer, PublicUser } from '../../api/userTypes';
import { confirmAction, footLabels, formatDate, initialsFor, positionLabels, tournamentStatusLabels } from '../../components/dashboard/dashboardModel';
import { crestOf, formatDay, matchDate, resultNote, roundName, sidesOf, statusTag, teamColor } from '../../components/matches/matchModel';
import { Crest, LiveTag, PitchLines } from '../../components/matches/MatchParts';
import { PageStatus } from '../../components/PageStatus';
import { PageTabs, TabPanel } from '../../components/PageTabs';
import type { SignInState } from '../../components/returnPath';
import { useTab } from '../../components/tabState';
import type { Tab } from '../../components/tabState';
import { useSession } from '../../session/sessionContext';
import {
  currentRow, matchTime, partIn, partLabels, perMatch, resultFor, resultLabels, sideOf, sortRows,
} from './profileModel';
import type { Part, Result, TournamentRow } from './profileModel';
import './profile.css';

type ProfileTab = 'overview' | 'matches' | 'statistics';
// goals, assists and lineups are read for this many of the latest matches
const DETAIL_LIMIT = 10;

// ---------- header ----------

function Photo({ user, name, color, number }: { user: PublicUser; name: string; color: string; number?: number }) {
  const [failed, setFailed] = useState<string>();
  const url = isDefaultAvatar(user.avatarUrl) ? undefined : user.avatarUrl;
  return (
    <div className="profile-photo" style={{ background: color }}>
      {url && url !== failed ? <img src={url} alt={`Photo of ${name}`} onError={() => setFailed(url)} /> : <span aria-hidden="true">{initialsFor(name)}</span>}
      {number !== undefined && <span className="profile-number" aria-label={`Shirt number ${number}`}>{number}</span>}
    </div>
  );
}

// The friend buttons follow where the two people stand. Guests are asked to log in; the owner edits the profile.
function FriendControls({ user, name }: { user: PublicUser; name: string }) {
  const { auth } = useSession();
  const location = useLocation();
  const accountId = auth.status === 'authenticated' ? auth.identity.sub : null;
  const relationship = useRelationship(user.id);
  const act = useFriendAction();

  if (auth.status === 'loading') return null;
  if (!accountId) {
    const state: SignInState = { from: location.pathname };
    return <div className="profile-actions"><Link className="button button--lime" to="/login" state={state}><UserPlus size={17} aria-hidden="true" />Log in to add friend</Link></div>;
  }
  if (accountId === user.id) {
    return (
      <div className="profile-actions">
        <Link className="button button--lime" to="/account/settings"><PenLine size={17} aria-hidden="true" />Edit profile</Link>
        <Link className="button button--outline" to="/account/player">Player profile</Link>
      </div>
    );
  }
  if (!relationship.data) return null;

  const busy = act.isPending;
  const button = (label: ReactNode, run: () => void, lime = false) => (
    <button type="button" className={`button ${lime ? 'button--lime' : 'button--outline'}`} disabled={busy} aria-busy={busy || undefined} onClick={run}>{label}</button>
  );
  const r = relationship.data;
  let controls: ReactNode;
  switch (r.status) {
    case 'friends':
      controls = (
        <>
          <span className="profile-state"><UserCheck size={17} aria-hidden="true" />Friends</span>
          {button('Remove friend', () => { if (confirmAction(`Remove ${name} from your friends?`)) act.mutate({ kind: 'unfriend', userId: user.id }); })}
        </>
      );
      break;
    case 'pending_outgoing':
      controls = (
        <>
          <span className="profile-state"><Check size={17} aria-hidden="true" />Request sent</span>
          {button('Cancel request', () => act.mutate({ kind: 'cancel', requestId: r.requestId }))}
        </>
      );
      break;
    case 'pending_incoming':
      controls = (
        <>
          <p className="profile-action-note">{name} sent you a friend request.</p>
          {button('Accept', () => act.mutate({ kind: 'accept', requestId: r.requestId }), true)}
          {button('Decline', () => act.mutate({ kind: 'reject', requestId: r.requestId }))}
        </>
      );
      break;
    case 'blocked_by_me':
      controls = (
        <>
          <p className="profile-action-note">You blocked {name}.</p>
          {button('Unblock', () => act.mutate({ kind: 'unblock', userId: user.id }))}
        </>
      );
      break;
    case 'none':
      controls = r.cooldownUntil
        ? <p className="profile-action-note">You can ask {name} again after {formatDate(r.cooldownUntil)}.</p>
        : button(<><UserPlus size={17} aria-hidden="true" />Add friend</>, () => act.mutate({ kind: 'send', userId: user.id }), true);
      break;
  }
  return (
    <div className="profile-actions">
      {controls}
      {act.isError && <p className="profile-action-error" role="alert">{apiErrorText(act.error, 'That did not work. Please try again.')}</p>}
    </div>
  );
}

function Band({ user, player, team, name }: { user: PublicUser; player: PublicPlayer | null | undefined; team: TournamentRow | undefined; name: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const relationship = useRelationship(user.id);
  const friends = useFriends(relationship.data?.status === 'friends');
  const online = friends.data?.items.find((item) => item.friend.id === user.id)?.online;
  const facts: [string, string][] = [
    ['Nationality', user.nationality],
    ...(player ? [
      ['Position', positionLabels[player.position]],
      ['Preferred foot', footLabels[player.preferredFoot]],
      ['Height', `${player.height} cm`],
      ['Shirt number', String(player.jerseyNumber)],
    ] as [string, string][] : []),
  ];
  return (
    <section className="match-pitch profile-band" aria-labelledby="profile-name">
      <PitchLines />
      <div className="wrap profile-band-inner">
        {location.key !== 'default'
          ? <button type="button" className="profile-back" onClick={() => navigate(-1)}><ArrowLeft size={17} aria-hidden="true" />Back</button>
          : <Link className="profile-back" to="/"><ArrowLeft size={17} aria-hidden="true" />PITCH home</Link>}
        <div className="profile-hero">
          <Photo user={user} name={name} color={team?.teamId ? teamColor(team.teamId) : 'var(--green)'} number={player?.jerseyNumber} />
          <div className="profile-id">
            <p className="profile-eyebrow">{player ? positionLabels[player.position] : 'PITCH member'}</p>
            <h1 id="profile-name">{name}</h1>
            <p className="profile-handle">
              @{user.username}
              {online !== undefined && <span className="profile-online" data-online={online}>{online ? 'Online' : 'Offline'}</span>}
            </p>
            {team?.teamId && team.teamName && (
              <p className="profile-team"><Crest team={crestOf({ id: team.teamId, name: team.teamName, logoUrl: null })} /><span className="visually-hidden">Team: </span>{team.teamName}</p>
            )}
          </div>
          <FriendControls user={user} name={user.firstName || name} />
        </div>
        <dl className="profile-facts">
          {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
    </section>
  );
}

// ---------- cards ----------

function Card({ title, id, more, children, className = '' }: { title: string; id: string; more?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`match-group profile-card ${className}`} aria-labelledby={id}>
      <div className="match-group-heading"><h2 id={id}>{title}</h2>{more}</div>
      {children}
    </section>
  );
}

const MoreButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="profile-more" onClick={onClick}>{label}<ArrowRight size={15} aria-hidden="true" /></button>
);

function Tiles({ items }: { items: [string, string, boolean?][] }) {
  return (
    <dl className="profile-tiles">
      {items.map(([label, value, highlight]) => <div key={label} data-highlight={highlight || undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function Career({ totals, onMore }: { totals: Counters; onMore: () => void }) {
  return (
    <Card title="Career on PITCH" id="career-title" more={<MoreButton label="All statistics" onClick={onMore} />}>
      {totals.matchesPlayed === 0 ? <p className="profile-empty">No matches played yet. Goals, assists and cards appear here after the first match.</p> : (
        <>
          <Tiles items={[
            ['Matches', String(totals.matchesPlayed)],
            ['Starts', String(totals.starts)],
            ['Goals', String(totals.goals), true],
            ['Assists', String(totals.assists)],
            ['Yellow cards', String(totals.yellowCards)],
            ['Red cards', String(totals.redCards)],
          ]} />
          <p className="profile-ratios">
            <span><strong>{perMatch(totals.goals, totals.matchesPlayed)}</strong> goals per match</span>
            <span><strong>{perMatch(totals.goals + totals.assists, totals.matchesPlayed)}</strong> goals + assists per match</span>
          </p>
        </>
      )}
    </Card>
  );
}

function ResultBadge({ result }: { result: Result }) {
  return <span className="profile-result" data-result={result}><span aria-hidden="true">{result}</span><span className="visually-hidden">{resultLabels[result]}</span></span>;
}

// One of the player's matches: when, who, the score, what the player did and the result.
function MatchLine({ match, teamId, tournament, part }: { match: Match; teamId: string; tournament: MatchTournament | undefined; part: Part | undefined }) {
  const sides = sidesOf(match, tournament);
  const played = match.status === 'live' || match.status === 'finished';
  const result = resultFor(match, teamId);
  const note = resultNote(match, sides);
  const round = roundName(match, tournament);
  return (
    <li>
      <Link className="profile-match" to={`/matches/${match.id}`}>
        <span className="profile-match-when">
          <strong>{formatDay(matchDate(match))}</strong>
          <span>{[tournament?.name, round].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="profile-match-teams">
          {[sides.home, sides.away].map((side) => (
            <span key={side.id} data-result={match.winnerTeamId ? (match.winnerTeamId === side.id ? 'won' : 'lost') : undefined}>
              <Crest team={side} /><span className="profile-match-name">{side.name}</span>
              {side.id === teamId && <><i className="profile-mine" aria-hidden="true" /><span className="visually-hidden"> (the player's team)</span></>}
            </span>
          ))}
          {note && <small>{note}</small>}
        </span>
        <span className="profile-match-score">
          {match.status === 'live' ? <LiveTag>Live</LiveTag> : null}
          {played ? <><span data-lost={match.winnerTeamId === sides.away.id || undefined}>{sides.home.score}</span><span data-lost={match.winnerTeamId === sides.home.id || undefined}>{sides.away.score}</span></>
            : <span className="profile-match-time">{statusTag(match)}</span>}
        </span>
        <span className="profile-match-part">
          {part && partLabels(part).map((label) => <span key={label.text} className="profile-chip" data-tone={label.tone}>{label.text}</span>)}
          {result && <ResultBadge result={result} />}
        </span>
      </Link>
    </li>
  );
}

type MatchData = { teamIds: ReadonlySet<string>; tournaments: Map<string, MatchTournament | undefined>; parts: Map<string, Part> };

function MatchList({ matches, data }: { matches: readonly Match[]; data: MatchData }) {
  return (
    <ul className="profile-match-list" role="list">
      {matches.map((match) => {
        const teamId = sideOf(match, data.teamIds);
        return teamId && <MatchLine key={match.id} match={match} teamId={teamId} tournament={data.tournaments.get(match.tournamentId)} part={data.parts.get(match.id)} />;
      })}
    </ul>
  );
}

// The team's last five results, oldest first, each linking to its match.
function Form({ matches, data }: { matches: readonly Match[]; data: MatchData }) {
  return (
    <Card title="Form" id="form-title">
      <ol className="profile-form" role="list">
        {matches.map((match) => {
          const teamId = sideOf(match, data.teamIds);
          const result = teamId && resultFor(match, teamId);
          if (!result) return null;
          const sides = sidesOf(match, data.tournaments.get(match.tournamentId));
          const opponent = sides.home.id === teamId ? sides.away : sides.home;
          return (
            <li key={match.id}>
              <Link to={`/matches/${match.id}`} title={`${resultLabels[result]} against ${opponent.name}, ${sides.home.score}–${sides.away.score}`}>
                <ResultBadge result={result} /><span className="visually-hidden"> against {opponent.name}, {sides.home.score}–{sides.away.score}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="profile-note">The team's last results, newest on the right.</p>
    </Card>
  );
}

const sum = (rows: readonly TournamentRow[], key: keyof Counters) => rows.reduce((total, row) => total + row[key], 0);

function Cards({ yellow, red }: { yellow: number; red: number }) {
  if (yellow === 0 && red === 0) return <span aria-label="No cards">–</span>;
  return (
    <span className="profile-cards">
      {yellow > 0 && <span><i className="tour-card" aria-hidden="true" />{yellow}<span className="visually-hidden"> yellow</span></span>}
      {red > 0 && <span><i className="tour-card tour-card--red" aria-hidden="true" />{red}<span className="visually-hidden"> red</span></span>}
    </span>
  );
}

// Every tournament the player is in. full: the Statistics tab, with every counter.
function TournamentTable({ rows, tournaments, full = false }: { rows: readonly TournamentRow[]; tournaments: Map<string, MatchTournament | undefined>; full?: boolean }) {
  const columns: [string, keyof Counters, boolean?][] = full
    ? [['P', 'matchesPlayed'], ['Starts', 'starts', true], ['Goals', 'goals'], ['Assists', 'assists'], ['Own goals', 'ownGoals', true]]
    : [['P', 'matchesPlayed'], ['Starts', 'starts', true], ['Goals', 'goals'], ['Assists', 'assists']];
  const titles: Record<string, string> = { P: 'Matches played' };
  return (
    <div className="profile-table-wrap">
      <table className="profile-table">
        <thead>
          <tr>
            <th scope="col">Tournament</th>
            <th scope="col" className="profile-hide-phone">Team</th>
            {columns.map(([label, , hide]) => <th key={label} scope="col" className={hide ? 'profile-hide-phone' : undefined}><abbr title={titles[label]}>{label}</abbr></th>)}
            <th scope="col">Cards</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const tournament = tournaments.get(row.tournamentId);
            return (
              <tr key={row.tournamentId}>
                <th scope="row">
                  <Link to={`/tournaments/${row.tournamentId}`}>{tournament?.name ?? 'Tournament'}</Link>
                  {tournament && (
                    <small>
                      <span className="profile-status" data-status={tournament.status}>{tournamentStatusLabels[tournament.status]}</span>
                      {tournament.league ? 'League' : 'Knockout'}
                    </small>
                  )}
                </th>
                <td className="profile-hide-phone profile-table-team">
                  {row.teamId && row.teamName ? <span><Crest team={crestOf({ id: row.teamId, name: row.teamName, logoUrl: tournament?.teams.get(row.teamId)?.logoUrl ?? null })} />{row.teamName}</span> : '–'}
                </td>
                {columns.map(([label, key, hide]) => <td key={label} className={hide ? 'profile-hide-phone' : undefined} data-strong={key === 'goals' || undefined}>{row[key]}</td>)}
                <td><Cards yellow={row.yellowCards} red={row.redCards} /></td>
              </tr>
            );
          })}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="profile-hide-phone" />
              {columns.map(([label, key, hide]) => <td key={label} className={hide ? 'profile-hide-phone' : undefined}>{sum(rows, key)}</td>)}
              <td><Cards yellow={sum(rows, 'yellowCards')} red={sum(rows, 'redCards')} /></td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// ---------- the page ----------

export default function UserProfilePage() {
  const { userId = '' } = useParams();
  const { auth } = useSession();
  const profile = usePublicProfile(userId);
  const found = !!profile.data;
  const stats = usePlayerStats(found ? userId : null);
  // whether the person plays in a tournament team; unknown while the statistics load
  const inTournament = stats.data ? stats.data.byTournament.length > 0 : stats.isError ? false : undefined;
  const player = usePublicPlayer(userId, found, inTournament);
  const rows = stats.data?.byTournament ?? [];
  const tournaments = useMatchTournaments(rows.map((row) => row.tournamentId));
  const teamIds = new Set(rows.flatMap((row) => (row.teamId ? [row.teamId] : [])));
  const matches = useTeamMatches([...teamIds]);
  const all = (matches.data ?? []).filter((match) => match.status !== 'cancelled' && sideOf(match, teamIds))
    .sort((a, b) => matchTime(b).localeCompare(matchTime(a)));
  const finished = all.filter((match) => match.status === 'finished');
  const coming = all.filter((match) => match.status !== 'finished').reverse();
  const details = useMatchDetails(finished.slice(0, DETAIL_LIMIT).map((match) => match.id));
  const playing = !!player.data || rows.length > 0;
  const tabs: Tab<ProfileTab>[] = playing ? [
    { id: 'overview', label: 'Overview' },
    { id: 'matches', label: 'Matches', count: matches.data ? all.length : undefined },
    { id: 'statistics', label: 'Statistics' },
  ] : [];
  const [tab, setTab] = useTab(tabs, 'overview');

  const malformed = !isUserId(userId);
  if (profile.isPending && !malformed) return <PageStatus title="Profile" message="Loading the profile…" loading />;
  if (!profile.data) {
    const unknown = malformed || [400, 404].includes(apiStatus(profile.error) ?? 0);
    return unknown ? <PageStatus title="Profile not found" message="This person does not exist, or deleted their profile." />
      : <PageStatus title="Profile unavailable" message="The profile could not be loaded. Please try again later." />;
  }

  const user = profile.data;
  const name = publicName(user);
  const self = auth.status === 'authenticated' && auth.identity.sub === user.id;
  const sorted = sortRows(rows, tournaments);
  const team = currentRow(rows, tournaments);
  const parts = new Map(finished.slice(0, DETAIL_LIMIT).map((match) => {
    const { events, lineups } = details.get(match.id) ?? {};
    return [match.id, partIn(user.id, events, lineups)];
  }));
  const data: MatchData = { teamIds, tournaments, parts };
  const matchesState = matches.isPending && teamIds.size > 0 ? <p className="profile-empty" role="status">Loading the matches…</p>
    : matches.isError ? <p className="profile-empty" role="status">The matches could not be loaded.</p> : null;
  const about = user.bio?.trim() && (
    <Card title="About" id="about-title"><p className="profile-bio">{user.bio}</p></Card>
  );
  const notPlaying = (
    <Card title="Not playing yet" id="not-playing-title">
      <p className="profile-empty">
        {self ? 'You have no player profile yet, so there are no matches or statistics to show.' : `${user.firstName || name} has no player profile, so there are no matches or statistics to show.`}
      </p>
      {self && <p className="profile-empty"><Link className="button match-outline" to="/account/player">Create your player profile</Link></p>}
    </Card>
  );

  return (
    <div className="matches-page profile-page">
      <Band user={user} player={player.data} team={team} name={name} />
      {!playing ? (
        <div className="wrap profile-content profile-solo">
          {about}
          {stats.isPending || player.isPending ? <p className="profile-empty" role="status">Loading…</p> : notPlaying}
        </div>
      ) : (
        <>
          <PageTabs tabs={tabs} active={tab} onSelect={setTab} label="Profile" idPrefix="profile" />
          <TabPanel idPrefix="profile" active={tab} className="wrap profile-content">
            {tab === 'overview' && (
              <div className="profile-overview">
                <div className="profile-col">
                  {stats.data ? <Career totals={stats.data.totals} onMore={() => setTab('statistics')} />
                    : <Card title="Career on PITCH" id="career-title"><p className="profile-empty" role="status">{stats.isError ? 'The statistics could not be loaded.' : 'Loading the statistics…'}</p></Card>}
                  {(finished.length > 0 || matchesState) && (
                    <Card title="Recent matches" id="recent-title" more={finished.length > 0 && <MoreButton label="All matches" onClick={() => setTab('matches')} />}>
                      {matchesState ?? <MatchList matches={finished.slice(0, 5)} data={data} />}
                    </Card>
                  )}
                </div>
                <div className="profile-col">
                  {about}
                  {finished.length > 0 && <Form matches={finished.slice(0, 5).reverse()} data={data} />}
                  {!player.data && !player.isPending && notPlaying}
                </div>
                {rows.length > 0 && (
                  <Card title="Tournaments" id="tournaments-title" className="profile-full">
                    <TournamentTable rows={sorted} tournaments={tournaments} />
                  </Card>
                )}
              </div>
            )}
            {tab === 'matches' && (
              <div className="profile-stack">
                {matchesState ?? (all.length === 0 ? <Card title="Matches" id="matches-title"><p className="profile-empty">No matches yet. They appear here once a tournament starts.</p></Card> : (
                  <>
                    {coming.length > 0 && <Card title="Live and upcoming" id="coming-title"><MatchList matches={coming} data={data} /></Card>}
                    {finished.length > 0 && (
                      <Card title="Played" id="played-title" more={<span>{finished.length} {finished.length === 1 ? 'match' : 'matches'}</span>}>
                        <MatchList matches={finished} data={data} />
                        {finished.length > DETAIL_LIMIT && <p className="profile-note">Goals, assists and minutes are shown for the {DETAIL_LIMIT} latest matches.</p>}
                      </Card>
                    )}
                  </>
                ))}
              </div>
            )}
            {tab === 'statistics' && (
              <div className="profile-stack">
                {!stats.data ? <Card title="Statistics" id="stats-title"><p className="profile-empty" role="status">{stats.isError ? 'The statistics could not be loaded.' : 'Loading the statistics…'}</p></Card> : (
                  <>
                    <Card title="Per match" id="per-match-title">
                      {stats.data.totals.matchesPlayed === 0 ? <p className="profile-empty">No matches played yet.</p> : (
                        <Tiles items={[
                          ['Goals per match', perMatch(stats.data.totals.goals, stats.data.totals.matchesPlayed), true],
                          ['Assists per match', perMatch(stats.data.totals.assists, stats.data.totals.matchesPlayed)],
                          ['Goals + assists', perMatch(stats.data.totals.goals + stats.data.totals.assists, stats.data.totals.matchesPlayed)],
                          ['Started', `${stats.data.totals.starts} of ${stats.data.totals.matchesPlayed}`],
                          ['Own goals', String(stats.data.totals.ownGoals)],
                          ['Cards', `${stats.data.totals.yellowCards} Y · ${stats.data.totals.redCards} R`],
                        ]} />
                      )}
                    </Card>
                    <Card title="By tournament" id="by-tournament-title">
                      {rows.length === 0 ? <p className="profile-empty">Not in a tournament yet.</p> : <TournamentTable rows={sorted} tournaments={tournaments} full />}
                    </Card>
                  </>
                )}
              </div>
            )}
          </TabPanel>
        </>
      )}
    </div>
  );
}
