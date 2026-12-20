import { useState } from 'react';
import { CalendarDays, ChartNoAxesColumn, CircleUserRound, ClipboardList, Compass, Mail, ShieldPlus, Trophy, Users } from 'lucide-react';
import { Link } from 'react-router';
import { useMyProfile, useMyTeams } from '../api/accountQueries';
import { useAnswerRequest, useIsOrganizer, useMyRequests, useMyUpcomingFixtures, useOrganizedTournaments } from '../api/competitionQueries';
import { useAccountId, useCanOrganize, useIsAdmin } from '../api/queryHelpers';
import { usePlayerStats } from '../api/statsQueries';
import { usePlayerProfile } from '../api/userQueries';
import {
  dashboardViewFor, formatDateTime, initialsFor, teamStatusLabels, teamTone, tournamentStatusLabels,
} from '../components/dashboard/dashboardModel';
import { Badge, Button, ButtonLink, EmptyState, ErrorText, LoadingText, Panel } from '../components/dashboard/WorkspaceUi';

function ProfileAvatar({ name, url }: { name: string; url?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className="workspace-profile-avatar" aria-hidden="true">
      {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} /> : initialsFor(name)}
    </span>
  );
}

// Numbers from stats-service: they grow as match-service reports the matches.
function StatsPanel() {
  const player = usePlayerProfile();
  const accountId = useAccountId();
  const stats = usePlayerStats(player.data?.status === 'ready' ? accountId : null);

  if (player.isPending) return <section className="workspace-card workspace-data-notice"><LoadingText>Loading your statistics…</LoadingText></section>;
  if (player.isError) return <section className="workspace-card workspace-data-notice"><ErrorText error={player.error} /></section>;
  if (player.data.status === 'missing') {
    return (
      <section className="workspace-card workspace-data-notice" aria-label="Statistics">
        <ChartNoAxesColumn size={20} aria-hidden="true" />
        <p>Create your <Link to="/account/player">player profile</Link> to join teams and track your statistics.</p>
      </section>
    );
  }
  if (stats.isError) return <section className="workspace-card workspace-data-notice"><ErrorText error={stats.error} fallback="Your statistics could not be loaded." /></section>;

  const totals = stats.data?.totals;
  const tiles: [string, number | string][] = [
    ['Matches', totals?.matchesPlayed ?? '–'],
    ['Starts', totals?.starts ?? '–'],
    ['Goals', totals?.goals ?? '–'],
    ['Assists', totals?.assists ?? '–'],
    ['Yellow cards', totals?.yellowCards ?? '–'],
    ['Red cards', totals?.redCards ?? '–'],
  ];

  return (
    <section className="workspace-card workspace-stats" aria-labelledby="workspace-stats-title" aria-busy={stats.isPending || undefined}>
      <h2 id="workspace-stats-title" className="visually-hidden">Your statistics</h2>
      {tiles.map(([label, value]) => (
        <div key={label} className="workspace-stat">
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </section>
  );
}

function UpcomingPanel() {
  const teams = useMyTeams();
  const upcoming = useMyUpcomingFixtures(teams.data);

  let content;
  if (teams.isPending || upcoming.isPending) content = <LoadingText>Loading your fixtures…</LoadingText>;
  else if (teams.isError) content = <ErrorText error={teams.error} />;
  else if (upcoming.fixtures.length === 0) {
    content = (
      <EmptyState icon={CalendarDays}>
        <p>No upcoming matches. Fixtures appear here once a tournament you play in has started.</p>
      </EmptyState>
    );
  } else {
    content = (
      <ul className="workspace-list" role="list">
        {upcoming.fixtures.slice(0, 6).map((fixture) => (
          <li key={fixture.id} className="workspace-list-row">
            <div className="workspace-list-copy">
              <strong>{fixture.homeTeam?.name ?? 'To be decided'} vs {fixture.awayTeam?.name ?? 'To be decided'}</strong>
              <span>{fixture.tournamentName} · {formatDateTime(fixture.scheduledAt)}</span>
            </div>
            {fixture.status === 'live' ? <Badge tone="positive">Live</Badge> : <Badge>Scheduled</Badge>}
          </li>
        ))}
      </ul>
    );
  }

  return <Panel title="Upcoming matches" icon={CalendarDays}>{content}</Panel>;
}

function InvitesPanel() {
  const requests = useMyRequests();
  const answer = useAnswerRequest();
  const invites = requests.data?.filter((r) => r.type === 'invite' && r.status === 'pending') ?? [];

  let content;
  if (requests.isPending) content = <LoadingText>Loading your invitations…</LoadingText>;
  else if (requests.isError) content = <ErrorText error={requests.error} />;
  else if (invites.length === 0) {
    content = <EmptyState icon={Mail}><p>No pending invitations. When a team leader invites you, it appears here.</p></EmptyState>;
  } else {
    content = (
      <ul className="workspace-list" role="list">
        {invites.map((invite) => (
          <li key={invite.id} className="workspace-list-row">
            <div className="workspace-list-copy">
              <strong>{invite.team?.name ?? 'A team'}</strong>
              <span>{invite.tournament?.name ?? 'Tournament'}{invite.message ? ` · “${invite.message}”` : ''}</span>
            </div>
            <div className="workspace-row-actions">
              <Button variant="primary" pending={answer.isPending && answer.variables?.id === invite.id}
                onClick={() => answer.mutate({ id: invite.id, action: 'accept' })}>Accept</Button>
              <Button variant="ghost" disabled={answer.isPending}
                onClick={() => answer.mutate({ id: invite.id, action: 'reject' })}>Decline</Button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Panel title="Invitations" icon={Mail} actions={<Link className="workspace-text-link" to="/account/teams">All requests</Link>}>
      {content}
      <ErrorText error={answer.error} />
    </Panel>
  );
}

function TeamsPanel() {
  const teams = useMyTeams();
  let content;

  if (teams.isPending) content = <LoadingText>Loading your teams…</LoadingText>;
  else if (teams.isError) content = <ErrorText error={teams.error} fallback="Your teams could not be loaded. Please try again later." />;
  else if (teams.data.length === 0) {
    content = (
      <EmptyState icon={Users} compact>
        <p>You are not in a team yet. <Link to="/account/tournaments">Find a tournament</Link> to create or join one.</p>
      </EmptyState>
    );
  } else {
    content = (
      <ul className="workspace-list" role="list">
        {teams.data.map((team) => (
          <li key={team.id}>
            <Link className="workspace-list-row workspace-list-row--link" to={`/account/teams/${team.id}`}>
              <div className="workspace-list-copy">
                <strong>{team.name}</strong>
                <span>{team.tournament.name} · {team.myRole === 'leader' ? 'Leader' : 'Member'} · {team.memberCount}/{team.maxPlayers} players</span>
              </div>
              <Badge tone={teamTone[team.status]}>{teamStatusLabels[team.status]}</Badge>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Panel title="Your teams" icon={Users} actions={<Link className="workspace-text-link" to="/account/teams">Manage</Link>}>
      {content}
    </Panel>
  );
}

// The organizer's tournaments that need something from them now.
function OrganizerPanel() {
  const organized = useOrganizedTournaments();
  const running = (organized.data?.items ?? []).filter((t) => t.status !== 'draft' && t.status !== 'completed' && t.status !== 'cancelled');
  const drafts = (organized.data?.items ?? []).filter((t) => t.status === 'draft').length;

  let content;
  if (organized.isPending) content = <LoadingText />;
  else if (organized.isError) content = <ErrorText error={organized.error} />;
  else if (running.length === 0) {
    content = (
      <EmptyState icon={ClipboardList} compact>
        <p>{drafts ? `You have ${drafts} ${drafts === 1 ? 'draft' : 'drafts'}. Open registration to let teams register.` : 'No tournament is running right now.'}</p>
      </EmptyState>
    );
  } else {
    content = (
      <ul className="workspace-list" role="list">
        {running.slice(0, 4).map((t) => (
          <li key={t.id}>
            <Link className="workspace-list-row workspace-list-row--link" to={`/account/tournaments/${t.id}`}>
              <div className="workspace-list-copy">
                <strong>{t.name}</strong>
                <span>{t.teams.approved}/{t.maxTeams} teams · {tournamentStatusLabels[t.status]}</span>
              </div>
              {t.teams.pending > 0
                ? <Badge tone="warning">{t.teams.pending} to review</Badge>
                : t.status === 'in_progress' ? <Badge tone="positive">Enter results</Badge> : null}
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Panel title="Tournaments you run" icon={ClipboardList} actions={<Link className="workspace-text-link" to="/account/organizing">See all</Link>}>
      {content}
    </Panel>
  );
}

export default function AccountDashboardPage() {
  const profile = useMyProfile();
  const teams = useMyTeams();
  const isOrganizer = useIsOrganizer();
  const canOrganize = useCanOrganize();
  const isAdmin = useIsAdmin();

  if (profile.data?.status !== 'ready') return <LoadingText>Loading your dashboard…</LoadingText>;

  const view = dashboardViewFor(profile.data.profile);
  const teamCount = teams.data?.length ?? 0;

  return (
    <>
      <div className="workspace-intro">
        <div>
          <p className="workspace-eyebrow">Your workspace</p>
          <h1>Welcome back, {view.user.displayName}.</h1>
          <p className="workspace-subtitle">Your football journey, all in one place.</p>
        </div>
        <ButtonLink variant="primary" to="/account/tournaments"><Compass size={17} aria-hidden="true" /> Explore tournaments</ButtonLink>
      </div>

      <div className="workspace-summary-grid">
        <section className="workspace-card workspace-welcome-card" aria-labelledby="workspace-welcome-title">
          <div>
            <h2 id="workspace-welcome-title">
              {teamCount ? `You are in ${teamCount} ${teamCount === 1 ? 'team' : 'teams'}.` : 'Your workspace is ready.'}
            </h2>
            <p>Browse tournaments, build your team and follow your fixtures from here.</p>
          </div>
          <span className="workspace-welcome-mark" aria-hidden="true"><Trophy size={30} /></span>
        </section>

        <section className="workspace-card workspace-profile-card" aria-labelledby="workspace-profile-title">
          <h2 id="workspace-profile-title">Account</h2>
          <div className="workspace-profile-identity">
            <ProfileAvatar name={view.user.displayName} url={view.user.avatarUrl} />
            <div className="workspace-profile-copy">
              <strong>{view.user.displayName}{canOrganize && <> <Badge tone="positive">{isAdmin ? 'Admin' : 'Organizer'}</Badge></>}</strong>
              <span>@{view.user.username}</span>
              <span>{view.user.email}</span>
            </div>
          </div>
          <p className="workspace-muted-note">Nationality: {view.user.nationality} · <Link to="/account/settings">Edit profile</Link></p>
        </section>
      </div>

      <StatsPanel />

      <div className="workspace-content-grid">
        <div className="workspace-left-stack">
          <UpcomingPanel />
          <InvitesPanel />
        </div>

        <div className="workspace-right-stack">
          {isOrganizer && <OrganizerPanel />}
          <Panel title="Quick actions" icon={CircleUserRound}>
            <div className="workspace-actions-list">
              <Link to="/account/tournaments"><Compass size={17} aria-hidden="true" />Explore tournaments</Link>
              <Link to="/account/player"><CircleUserRound size={17} aria-hidden="true" />Player profile</Link>
              <Link to="/account/tournaments/new"><ShieldPlus size={17} aria-hidden="true" />{canOrganize ? 'Create a tournament' : 'Organize a tournament'}</Link>
              {isOrganizer && <Link to="/account/organizing"><ClipboardList size={17} aria-hidden="true" />My tournaments</Link>}
            </div>
          </Panel>

          <TeamsPanel />
        </div>
      </div>
    </>
  );
}
