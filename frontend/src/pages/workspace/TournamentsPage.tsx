import { useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarDays, Compass, Flag, Mail, Megaphone, Plus, ShieldCheck, Trophy, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useMyTeams } from '../../api/accountQueries';
import { useModeratedTournaments, useMyRequests, useOrganizedTournaments } from '../../api/competitionQueries';
import type { TeamStatus, TournamentFormat, TournamentStatus } from '../../api/competitionTypes';
import { useAccountId, useCanOrganize } from '../../api/queryHelpers';
import { formatDate, formatLabels, tournamentStatusLabels, tournamentTone } from '../../components/dashboard/dashboardModel';
import { Badge, ButtonLink, EmptyState, ErrorText, LoadingText, PageHeader } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';

// One tournament the account takes part in, however it does.
type Entry = {
  id: string;
  name: string;
  status: TournamentStatus;
  format?: TournamentFormat;
  startDate?: string;
  registrationOpen?: boolean;
  registrationDeadline?: string;
  teamsLine?: string;
  organizer: boolean;
  // on the tournament's moderator list: runs its matches
  moderator: boolean;
  team?: { name: string; status: TeamStatus; leader: boolean };
  request?: { kind: 'join' | 'invite'; teamName: string };
};

type View = 'all' | 'playing' | 'organizing';
const playing = (entry: Entry) => !!entry.team || !!entry.request;
const running = (entry: Entry) => entry.organizer || entry.moderator;

const groups: { title: string; statuses: TournamentStatus[]; latestFirst?: boolean }[] = [
  { title: 'Happening now', statuses: ['in_progress'] },
  { title: 'Coming up', statuses: ['draft', 'registration_open', 'registration_closed'] },
  { title: 'Finished', statuses: ['completed', 'cancelled'], latestFirst: true },
];

const teamNotes: Record<TeamStatus, string> = {
  approved: 'Playing for',
  forming: 'Still forming:',
  pending: 'Waiting for approval:',
  rejected: 'Not accepted:',
};

function RoleLine({ icon: Icon, children, tone = 'text-green' }: { icon: LucideIcon; children: ReactNode; tone?: string }) {
  return (
    <li className="flex min-w-0 items-start gap-2 text-xs leading-[1.45] font-semibold text-ink-soft">
      <Icon size={15} aria-hidden="true" className={`mt-px flex-none ${tone}`} />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </li>
  );
}

function Card({ entry }: { entry: Entry }) {
  const { team, request } = entry;
  const status = entry.status === 'registration_open' && entry.registrationOpen === false ? 'registration_closed' : entry.status;
  return (
    <Link to={`/account/tournaments/${entry.id}`}
      className={`${ui.card} workspace-tournament-card group !gap-3 !p-[18px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green`}>
      <div className="flex items-center justify-between gap-2">
        <Badge tone={tournamentTone[status]}>{tournamentStatusLabels[status]}</Badge>
        {entry.format && <span className="text-2xs font-semibold text-muted">{formatLabels[entry.format]}</span>}
      </div>
      <h3 className="text-[1.0625rem] leading-[1.25] tracking-[-0.02em] wrap-anywhere group-hover:text-green">{entry.name}</h3>
      {(entry.startDate || entry.teamsLine) && (
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-muted">
          {entry.startDate && <li className="flex items-center gap-1.5"><CalendarDays size={14} aria-hidden="true" />{entry.status === 'in_progress' || entry.status === 'completed' ? 'Started' : 'Starts'} {formatDate(entry.startDate)}</li>}
          {entry.teamsLine && <li className="flex items-center gap-1.5"><Users size={14} aria-hidden="true" />{entry.teamsLine}</li>}
        </ul>
      )}
      <ul className="m-0 mt-auto grid list-none gap-1.5 border-t border-divider p-0 pt-3">
        {entry.organizer && <RoleLine icon={ShieldCheck}>You organize this</RoleLine>}
        {entry.moderator && !entry.organizer && (
          <RoleLine icon={Flag}>You moderate this{entry.status === 'in_progress' ? ': run its matches' : ''}</RoleLine>
        )}
        {team && (
          <RoleLine icon={Users} tone={team.status === 'rejected' ? 'text-danger' : team.status === 'approved' ? 'text-green' : 'text-warning'}>
            {teamNotes[team.status]} <strong className="text-ink">{team.name}</strong>{team.leader ? ' · Leader' : ''}
          </RoleLine>
        )}
        {request && (
          <RoleLine icon={request.kind === 'join' ? Megaphone : Mail} tone="text-warning">
            {request.kind === 'join' ? <>Asked to join <strong className="text-ink">{request.teamName}</strong></> : <><strong className="text-ink">{request.teamName}</strong> invited you</>}
          </RoleLine>
        )}
        {entry.registrationOpen && entry.registrationDeadline && !entry.team && entry.organizer && (
          <RoleLine icon={CalendarDays}>Registration open until {formatDate(entry.registrationDeadline)}</RoleLine>
        )}
      </ul>
    </Link>
  );
}

// The tournaments the account organizes or plays in. Every other tournament is on the public Tournaments page.
export default function TournamentsPage() {
  const accountId = useAccountId();
  const canOrganize = useCanOrganize();
  const organized = useOrganizedTournaments();
  const moderated = useModeratedTournaments();
  const teams = useMyTeams();
  const requests = useMyRequests();
  const [role, setRole] = useState<View>('all');

  const entries = new Map<string, Entry>();
  const entryFor = (id: string, base: Omit<Entry, 'organizer' | 'moderator'>) => {
    const entry = entries.get(id) ?? { ...base, organizer: false, moderator: false };
    entries.set(id, { ...base, ...entry });
    return entries.get(id) as Entry;
  };
  // an admin's list holds every tournament: here only the ones they made
  for (const t of organized.data?.items.filter((item) => item.createdById === accountId) ?? []) {
    const entry = entryFor(t.id, {
      id: t.id, name: t.name, status: t.status, format: t.format, startDate: t.startDate,
      registrationOpen: t.registrationOpen, registrationDeadline: t.registrationDeadline,
      teamsLine: `${t.teams.approved}/${t.maxTeams} teams${t.teams.pending ? ` · ${t.teams.pending} to review` : ''}`,
    });
    entry.organizer = true;
  }
  for (const t of moderated.data ?? []) {
    const entry = entryFor(t.id, {
      id: t.id, name: t.name, status: t.status, format: t.format, startDate: t.startDate,
      registrationOpen: t.registrationOpen, registrationDeadline: t.registrationDeadline,
      teamsLine: `${t.teams.approved}/${t.maxTeams} teams`,
    });
    entry.moderator = true;
  }
  for (const team of teams.data ?? []) {
    const t = team.tournament;
    const entry = entryFor(t.id, {
      id: t.id, name: t.name, status: t.status, format: t.format, startDate: t.startDate,
      registrationOpen: t.registrationOpen, registrationDeadline: t.registrationDeadline,
    });
    entry.team = { name: team.name, status: team.status, leader: team.myRole === 'leader' };
  }
  for (const request of requests.data ?? []) {
    if (request.status !== 'pending' || request.userId !== accountId || !request.tournament) continue;
    const entry = entryFor(request.tournamentId, { id: request.tournamentId, name: request.tournament.name, status: request.tournament.status });
    if (!entry.team) entry.request = { kind: request.type, teamName: request.team?.name ?? 'A team' };
  }

  const all = [...entries.values()];
  const both = all.some(running) && all.some(playing);
  const shown = all.filter((entry) => role === 'all' || !both || (role === 'organizing' ? running(entry) : playing(entry)));
  const loading = organized.isLoading || moderated.isLoading || teams.isLoading || requests.isLoading;
  const failed = [organized, moderated, teams, requests].find((query) => query.isError);
  const counts: Record<View, number> = { all: all.length, playing: all.filter(playing).length, organizing: all.filter(running).length };
  // someone who only moderates doesn't organize
  const runningLabel = all.some((entry) => entry.organizer) ? 'Organizing' : 'Moderating';
  const browse = <ButtonLink variant="secondary" to="/tournaments"><Compass size={16} aria-hidden="true" />Browse tournaments</ButtonLink>;

  return (
    <>
      <PageHeader
        eyebrow="Your football"
        title="My tournaments"
        subtitle="The tournaments you play in, organize or moderate. To find a new one, browse all the tournaments."
        actions={(
          <>
            {browse}
            {canOrganize && <ButtonLink variant="primary" to="/account/tournaments/new"><Plus size={16} aria-hidden="true" />Create tournament</ButtonLink>}
          </>
        )}
      />

      {failed && <ErrorText error={failed.error} fallback="Some of your tournaments could not be loaded. Please try again later." />}
      {loading ? <LoadingText>Loading your tournaments…</LoadingText> : all.length === 0 ? (
        <section className={`${ui.card} ${ui.panelPadding}`}>
          <EmptyState icon={Trophy}>
            <p><strong>You&#39;re not in a tournament yet.</strong></p>
            <p>Browse the tournaments, then create a team or ask to join one.{canOrganize ? ' Or create your own tournament.' : ''}</p>
            <div className={`${ui.buttonRow} justify-center`}>{browse}</div>
          </EmptyState>
        </section>
      ) : (
        <>
          {both && (
            <div role="group" aria-label="Show" className="mb-5 inline-flex flex-wrap gap-1 rounded-full bg-sage p-1">
              {(['all', 'playing', 'organizing'] as const).map((value) => (
                <button key={value} type="button" aria-pressed={role === value} onClick={() => setRole(value)}
                  className={`min-h-9 cursor-pointer rounded-full border-0 px-4 text-sm font-bold focus-visible:outline-3 focus-visible:outline-green ${role === value ? 'bg-white text-ink shadow-card' : 'bg-transparent text-ink-soft hover:text-ink'}`}>
                  {{ all: 'All', playing: 'Playing', organizing: runningLabel }[value]}
                  <span className="ml-1.5 text-xs font-semibold text-muted">{counts[value]}</span>
                </button>
              ))}
            </div>
          )}
          {groups.map((group) => {
            const items = shown.filter((entry) => group.statuses.includes(entry.status))
              .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? '') * (group.latestFirst ? -1 : 1));
            if (items.length === 0) return null;
            return (
              <section key={group.title} aria-labelledby={`group-${group.title}`} className="mb-7">
                <h2 id={`group-${group.title}`} className="mb-3 flex items-center gap-2 text-base tracking-[-0.02em]">
                  {group.title}<span className="rounded-full bg-surface px-2 py-0.5 text-2xs font-bold text-muted">{items.length}</span>
                </h2>
                <ul className="workspace-tournament-grid !grid-cols-[repeat(auto-fill,minmax(280px,1fr))]" role="list">
                  {items.map((entry) => <li key={entry.id}><Card entry={entry} /></li>)}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
