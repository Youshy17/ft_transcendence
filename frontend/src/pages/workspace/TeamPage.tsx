import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChartNoAxesColumn, Crown, Inbox, Mail, PenLine, Search, Shield, UserPlus, Users } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  LOGO_MAX_BYTES, useAnswerRequest, useInvitePlayer, useRemoveMember, useTeam, useTeamAction, useTeamLogo, useTeamRequests, useTournament,
  useUpdateTeam,
} from '../../api/competitionQueries';
import type { TeamDetail } from '../../api/competitionTypes';
import { apiErrorText } from '../../api/errors';
import { useTeamStats } from '../../api/statsQueries';
import { publicName, usePublicUsers, useUserSearch } from '../../api/userQueries';
import type { PublicUser } from '../../api/userTypes';
import { AccountInput } from '../../components/account/AccountField';
import { confirmAction, teamStatusLabels, teamTone, tournamentGenderLabels, tournamentStatusLabels } from '../../components/dashboard/dashboardModel';
import { Badge, Button, DetailList, EmptyState, ErrorText, LoadingText, Notice, PageHeader, PageSkeleton, Panel, SuccessText } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';
import { PersonAvatar } from '../../components/dashboard/PersonRow';
import { PicturePicker } from '../../components/dashboard/PicturePicker';
import { pictureErrorText } from '../../components/dashboard/pictures';
import { profilePath } from '../../components/profilePath';
import { Crest } from '../../components/matches/MatchParts';
import { crestOf } from '../../components/matches/matchModel';
import { useSession } from '../../session/sessionContext';
import { teamSchema } from './workspaceSchemas';

// sent by the form that creates a team, when the logo chosen there could not be saved
export type CreatedTeamState = { logoError?: string };

const rosterOpen = (team: TeamDetail) => team.status === 'forming' || team.status === 'rejected';
const notStarted = (team: TeamDetail) => ['draft', 'registration_open', 'registration_closed'].includes(team.tournament.status);

// The logo, as it shows on the match and tournament pages. It is saved as soon as it is chosen.
// notice: a logo chosen while creating the team that could not be saved then.
function TeamLogo({ team, notice }: { team: TeamDetail; notice?: string }) {
  const logo = useTeamLogo();
  const pending = logo.isPending ? (logo.variables.file ? 'upload' : 'remove') : undefined;
  const error = logo.isError ? pictureErrorText(logo.error, LOGO_MAX_BYTES, 'The logo could not be saved.') : logo.isIdle ? notice : undefined;
  return (
    <div className="workspace-logo-editor">
      <Crest key={team.logoUrl ?? 'none'} team={crestOf(team)} letter />
      <div className="workspace-logo-copy">
        <strong>Logo</strong>
        <p>{team.logoUrl ? 'Shown on the match and tournament pages.' : 'Without a logo, the team gets a shield with its first letter.'}</p>
        <PicturePicker id="team-logo-file" noun="logo" maxBytes={LOGO_MAX_BYTES} hasPicture={!!team.logoUrl} pending={pending} error={error}
          onChoose={(file) => logo.mutate({ teamId: team.id, file })}
          onRemove={() => { if (confirmAction('Remove the team logo?')) logo.mutate({ teamId: team.id, file: null }); }} />
        {logo.isSuccess && <SuccessText>{logo.variables.file ? 'Logo saved.' : 'Logo removed.'}</SuccessText>}
      </div>
    </div>
  );
}

function EditTeamForm({ team }: { team: TeamDetail }) {
  const update = useUpdateTeam(team.id);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(teamSchema),
    defaultValues: { name: team.name, shortName: team.shortName ?? '' },
  });

  const submit = handleSubmit(async ({ name, shortName }) => {
    try {
      await update.mutateAsync({ name, shortName: shortName || null });
    } catch (error) {
      setError('root', { message: apiErrorText(error, 'The team could not be updated.') });
    }
  });

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      <div className="account-pair">
        <AccountInput {...register('name')} id="edit-team-name" label="Team name" required error={errors.name?.message} />
        <AccountInput {...register('shortName')} id="edit-team-short" label="Short name" optional error={errors.shortName?.message} />
      </div>
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={isSubmitting} disabled={!isDirty}>Save changes</Button>
        {update.isSuccess && !isDirty && <SuccessText>Saved.</SuccessText>}
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

function InvitePlayers({ team, excluded }: { team: TeamDetail; excluded: Set<string> }) {
  const [term, setTerm] = useState('');
  // a men's or women's team only finds players it can invite
  const gender = useTournament(team.tournamentId).data?.gender;
  const search = useUserSearch(term, gender === 'men' ? 'male' : gender === 'women' ? 'female' : undefined);
  const invite = useInvitePlayer(team.id);
  const results = search.data?.items.filter((user) => !excluded.has(user.id)) ?? [];

  return (
    <div className="workspace-invite">
      <label className="workspace-search">
        <Search size={16} aria-hidden="true" />
        <span className="visually-hidden">Search players by name or username</span>
        <input type="search" value={term} placeholder="Search players by name or username" onChange={(event) => setTerm(event.target.value)} />
      </label>
      {term.trim().length < 2 ? (
        <p className={ui.panelText}>
          Type at least 2 characters. Only players with a player profile can be invited
          {gender && gender !== 'mixed' ? `, and in a ${tournamentGenderLabels[gender].toLowerCase()} tournament only ${gender === 'men' ? 'male' : 'female'} players` : ''}.
        </p>
      ) : search.isPending ? <LoadingText rows={2}>Searching…</LoadingText> : search.isError ? <ErrorText error={search.error} /> : results.length === 0 ? (
        <p className={ui.panelText}>No players found.</p>
      ) : (
        <ul className="workspace-list" role="list">
          {results.map((user) => (
            <li key={user.id} className="workspace-list-row">
              <div className="workspace-list-copy">
                <strong>{publicName(user)}</strong>
                <span>@{user.username} · {user.nationality}</span>
              </div>
              <Button pending={invite.isPending && invite.variables === user.id} disabled={invite.isPending}
                onClick={() => invite.mutate(user.id)}>Invite</Button>
            </li>
          ))}
        </ul>
      )}
      {invite.isSuccess && <p><SuccessText>Invitation sent.</SuccessText></p>}
      <ErrorText error={invite.error} />
    </div>
  );
}

function TeamRequestsPanel({ team, names }: { team: TeamDetail; names: Map<string, PublicUser | null | undefined> }) {
  const requests = useTeamRequests(team.id);
  const answer = useAnswerRequest();
  const joins = requests.data?.filter((r) => r.type === 'join') ?? [];
  const invites = requests.data?.filter((r) => r.type === 'invite') ?? [];

  if (requests.isPending) return <Panel title="Requests" icon={Inbox}><LoadingText /></Panel>;
  if (requests.isError) return <Panel title="Requests" icon={Inbox}><ErrorText error={requests.error} /></Panel>;

  const row = (id: string, userId: string, actions: { action: 'accept' | 'reject' | 'cancel'; label: string; variant: 'primary' | 'ghost' }[]) => (
    <li key={id} className="workspace-list-row">
      <div className="workspace-list-copy"><strong>{publicName(names.get(userId))}</strong></div>
      <div className="workspace-row-actions">
        {actions.map(({ action, label, variant }) => (
          <Button key={action} variant={variant} disabled={answer.isPending}
            pending={answer.isPending && answer.variables?.id === id && answer.variables.action === action}
            onClick={() => answer.mutate({ id, action })}>{label}</Button>
        ))}
      </div>
    </li>
  );

  return (
    <Panel title="Requests" icon={Inbox}>
      <h3 className="workspace-subheading">Asking to join ({joins.length})</h3>
      {joins.length ? <ul className="workspace-list" role="list">{joins.map((r) => row(r.id, r.userId, [
        { action: 'accept', label: 'Accept', variant: 'primary' }, { action: 'reject', label: 'Decline', variant: 'ghost' },
      ]))}</ul> : <EmptyState icon={Inbox} compact><p>No join requests.</p></EmptyState>}
      <h3 className="workspace-subheading">Invitations sent ({invites.length})</h3>
      {invites.length ? <ul className="workspace-list" role="list">{invites.map((r) => row(r.id, r.userId, [
        { action: 'cancel', label: 'Cancel', variant: 'ghost' },
      ]))}</ul> : <EmptyState icon={Mail} compact><p>No open invitations.</p></EmptyState>}
      <ErrorText error={answer.error} />
    </Panel>
  );
}

function TeamView({ team, accountId }: { team: TeamDetail; accountId: string }) {
  const navigate = useNavigate();
  const action = useTeamAction(team.id);
  const remove = useRemoveMember(team.id);
  const update = useUpdateTeam(team.id);
  const requests = useTeamRequests(team.id, team.leaderId === accountId);
  const isLeader = team.leaderId === accountId;
  const isMember = team.members.some((m) => m.userId === accountId);
  const names = usePublicUsers([...team.members.map((m) => m.userId), ...(requests.data?.map((r) => r.userId) ?? [])]);
  const open = rosterOpen(team);
  const canGrow = open && team.tournament.registrationOpen && !team.isFull;
  // a logo chosen while creating the team that could not be saved (TournamentDetailPage CreateTeamForm)
  const logoNotice = (useLocation().state as CreatedTeamState | null)?.logoError;

  const disband = () => {
    if (!confirmAction(`Disband ${team.name}? Every member leaves the team.`)) return;
    action.mutate('disband', { onSuccess: () => navigate('/account/teams', { replace: true }) });
  };
  const leave = () => {
    if (!confirmAction(`Leave ${team.name}?`)) return;
    remove.mutate(accountId, { onSuccess: () => navigate('/account/teams', { replace: true }) });
  };
  const removeMember = (userId: string) => {
    if (confirmAction(`Remove ${publicName(names.get(userId), 'this player')} from the team?`)) remove.mutate(userId);
  };

  const invitedOrMember = new Set([...team.members.map((m) => m.userId), ...(requests.data?.map((r) => r.userId) ?? [])]);
  const enough = team.memberCount >= team.minPlayers;

  return (
    <>
      <PageHeader
        back={{ to: '/account/teams', label: 'My teams' }}
        eyebrow={team.tournament.name}
        title={team.shortName ? `${team.name} (${team.shortName})` : team.name}
        subtitle={<span className="workspace-team-identity"><Crest team={crestOf(team)} letter /><Badge tone={teamTone[team.status]}>{teamStatusLabels[team.status]}</Badge></span>}
      />
      {team.status === 'rejected' && team.rejectionReason && (
        <Notice tone="error">Rejected: {team.rejectionReason}. Update the team and submit it again.</Notice>
      )}
      <div className="workspace-content-grid">
        <div className="workspace-left-stack">
          <Panel title="Members" count={`${team.memberCount}/${team.maxPlayers}`} id="team-members" icon={Users}>
            <ul className="workspace-list" role="list">
              {team.members.map((member) => {
                const user = names.get(member.userId);
                return (
                  <li key={member.userId} className="workspace-list-row workspace-list-row--wrap">
                    <div className="workspace-person">
                      <PersonAvatar user={user} />
                      <div className="workspace-list-copy">
                        <strong>{user ? <Link to={profilePath(user.id)}>{publicName(user)}</Link> : publicName(user)}{member.userId === accountId ? ' (you)' : ''}</strong>
                        <span>{user ? `@${user.username}` : 'Profile unavailable'}</span>
                      </div>
                    </div>
                    <div className="workspace-row-actions">
                      {member.isLeader && <Badge tone="positive">Leader</Badge>}
                      {member.isCaptain && <Badge><Crown size={12} aria-hidden="true" /> Captain</Badge>}
                      {isLeader && !member.isCaptain && team.tournament.status !== 'completed' && team.tournament.status !== 'cancelled' && (
                        <Button variant="ghost" disabled={update.isPending} onClick={() => update.mutate({ captainId: member.userId })}>Make captain</Button>
                      )}
                      {isLeader && open && !member.isLeader && (
                        <Button variant="ghost" disabled={remove.isPending} onClick={() => removeMember(member.userId)}>Remove</Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <ErrorText error={update.error ?? remove.error} />
          </Panel>

          {isLeader && canGrow && (
            <Panel title="Invite players" icon={UserPlus}>
              <InvitePlayers team={team} excluded={new Set([...invitedOrMember, accountId])} />
            </Panel>
          )}
          {isLeader && open && (
            <Panel title="Team details" icon={PenLine}>
              <TeamLogo team={team} notice={logoNotice} />
              <EditTeamForm team={team} />
            </Panel>
          )}
        </div>

        <div className="workspace-right-stack">
          <Panel title="Registration" icon={Shield}>
            <DetailList items={[
              ['Tournament', <Link key="t" to={`/account/tournaments/${team.tournamentId}`}>{team.tournament.name}</Link>],
              ['Tournament status', tournamentStatusLabels[team.tournament.status]],
              ['Players needed', `${team.minPlayers}–${team.maxPlayers}`],
            ]} />
            {isLeader && (
              <div className={ui.buttonRow}>
                {open && (
                  <Button variant="primary" pending={action.isPending && action.variables === 'submit'}
                    disabled={!enough || !team.tournament.registrationOpen || action.isPending}
                    onClick={() => action.mutate('submit')}>Submit for approval</Button>
                )}
                {(team.status === 'pending' || team.status === 'approved') && notStarted(team) && (
                  <Button pending={action.isPending && action.variables === 'withdraw'} onClick={() => action.mutate('withdraw')}>Withdraw</Button>
                )}
                {notStarted(team) && <Button variant="danger" pending={action.isPending && action.variables === 'disband'} onClick={disband}>Disband team</Button>}
              </div>
            )}
            {isLeader && open && !enough && (
              <p className={ui.panelText}>You need at least {team.minPlayers} players before you can submit.</p>
            )}
            {isLeader && team.status === 'pending' && <p className={ui.panelText}>The organizer is reviewing the team. Withdraw it to change the roster.</p>}
            {isMember && !isLeader && open && (
              <div className={ui.buttonRow}><Button variant="danger" pending={remove.isPending} onClick={leave}>Leave team</Button></div>
            )}
            <ErrorText error={action.error ?? (isLeader ? null : remove.error)} />
          </Panel>
          {team.status === 'approved' && (team.tournament.status === 'in_progress' || team.tournament.status === 'completed') && <TeamStatsPanel team={team} />}
          {isLeader && <TeamRequestsPanel team={team} names={names} />}
        </div>
      </div>
    </>
  );
}

// From stats-service, once the team's tournament has started.
function TeamStatsPanel({ team }: { team: TeamDetail }) {
  const stats = useTeamStats(team.id);
  return (
    <Panel title="Statistics" icon={ChartNoAxesColumn}>
      {stats.isPending ? <LoadingText /> : stats.isError ? <ErrorText error={stats.error} fallback="The statistics could not be loaded." /> : !stats.data ? (
        <EmptyState icon={ChartNoAxesColumn} compact><p>No statistics yet. They appear once the team plays its first match.</p></EmptyState>
      ) : (
        <DetailList items={[
          ['Played', String(stats.data.played)],
          ['Won · drawn · lost', `${stats.data.won} · ${stats.data.drawn} · ${stats.data.lost}`],
          ['Goals for · against', `${stats.data.goalsFor} · ${stats.data.goalsAgainst}`],
          ['Clean sheets', String(stats.data.cleanSheets)],
          ['Cards', `${stats.data.yellowCards} yellow · ${stats.data.redCards} red`],
        ]} />
      )}
    </Panel>
  );
}

export default function TeamPage() {
  const { teamId } = useParams();
  const team = useTeam(teamId);
  const { auth } = useSession();
  const back = { to: '/account/teams', label: 'My teams' };

  if (team.isPending) return <><PageHeader title="Team" back={back} /><PageSkeleton label="Loading the team…" header={false} /></>;
  if (team.isError || auth.status !== 'authenticated') {
    return (
      <>
        <PageHeader title="Team" back={back} />
        <EmptyState icon={Users}><ErrorText error={team.error} fallback="This team could not be loaded. It may have been disbanded." /></EmptyState>
      </>
    );
  }
  return <TeamView team={team.data} accountId={auth.identity.sub} />;
}
