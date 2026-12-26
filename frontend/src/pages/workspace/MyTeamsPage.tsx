import { History, Mail, Send, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useMyTeams } from '../../api/accountQueries';
import { useAnswerRequest, useMyRequests } from '../../api/competitionQueries';
import type { RequestAction } from '../../api/competitionQueries';
import type { TeamRequest } from '../../api/competitionTypes';
import { formatDate, teamStatusLabels, teamTone } from '../../components/dashboard/dashboardModel';
import { Crest } from '../../components/matches/MatchParts';
import { crestOf } from '../../components/matches/matchModel';
import { Badge, Button, ButtonLink, EmptyState, ErrorText, LoadingText, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';

const requestStatusLabels: Record<TeamRequest['status'], string> = {
  pending: 'Pending', accepted: 'Accepted', rejected: 'Declined', cancelled: 'Cancelled',
};

function RequestRow({ request, actions }: { request: TeamRequest; actions?: { action: RequestAction; label: string; variant: 'primary' | 'ghost' }[] }) {
  const answer = useAnswerRequest();
  return (
    <li className="workspace-list-row workspace-list-row--wrap">
      <div className="workspace-list-copy">
        <strong>{request.team?.name ?? 'Team'}</strong>
        <span>
          {request.tournament ? <Link to={`/account/tournaments/${request.tournament.id}`}>{request.tournament.name}</Link> : 'Tournament'}
          {' · '}{formatDate(request.createdAt)}{request.message ? ` · “${request.message}”` : ''}
        </span>
      </div>
      <div className="workspace-row-actions">
        {actions ? actions.map(({ action, label, variant }) => (
          <Button key={action} variant={variant} pending={answer.isPending && answer.variables?.action === action}
            disabled={answer.isPending} onClick={() => answer.mutate({ id: request.id, action })}>{label}</Button>
        )) : <Badge tone={request.status === 'accepted' ? 'positive' : 'neutral'}>{requestStatusLabels[request.status]}</Badge>}
      </div>
      <ErrorText error={answer.error} />
    </li>
  );
}

export default function MyTeamsPage() {
  const teams = useMyTeams();
  const requests = useMyRequests();

  const pending = requests.data?.filter((r) => r.status === 'pending') ?? [];
  const invites = pending.filter((r) => r.type === 'invite');
  const joins = pending.filter((r) => r.type === 'join');
  const history = requests.data?.filter((r) => r.status !== 'pending').slice(0, 10) ?? [];

  const requestList = (items: TeamRequest[], icon: LucideIcon, empty: string, actions?: Parameters<typeof RequestRow>[0]['actions']) => {
    if (requests.isPending) return <LoadingText />;
    if (requests.isError) return <ErrorText error={requests.error} />;
    if (!items.length) return <EmptyState icon={icon} compact><p>{empty}</p></EmptyState>;
    return <ul className="workspace-list" role="list">{items.map((r) => <RequestRow key={r.id} request={r} actions={actions} />)}</ul>;
  };

  return (
    <>
      <PageHeader
        eyebrow="Your football"
        title="My teams"
        subtitle="Teams you lead or play for, and the invitations and requests waiting for an answer."
        actions={<ButtonLink to="/tournaments">Find a tournament</ButtonLink>}
      />
      <div className="workspace-content-grid">
        <div className="workspace-left-stack">
          <Panel title="Teams" icon={Users}>
            {teams.isPending ? <LoadingText /> : teams.isError ? <ErrorText error={teams.error} /> : teams.data.length === 0 ? (
              <EmptyState icon={Users}>
                <p>You are not in a team yet. Open a tournament with registration open to create a team or ask to join one.</p>
              </EmptyState>
            ) : (
              <ul className="workspace-list" role="list">
                {teams.data.map((team) => (
                  <li key={team.id}>
                    <Link className="workspace-list-row workspace-list-row--link" to={`/account/teams/${team.id}`}>
                      <div className="workspace-person workspace-team-crest">
                        <Crest team={crestOf(team)} letter />
                        <div className="workspace-list-copy">
                          <strong>{team.name}</strong>
                          <span>{team.tournament.name} · {team.myRole === 'leader' ? 'Leader' : 'Member'} · {team.memberCount}/{team.maxPlayers} players</span>
                        </div>
                      </div>
                      <Badge tone={teamTone[team.status]}>{teamStatusLabels[team.status]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Recent answers" icon={History}>
            {requestList(history, History, 'Answered and cancelled requests appear here.')}
          </Panel>
        </div>
        <div className="workspace-right-stack">
          <Panel title="Invitations" count={invites.length} id="my-invitations" icon={Mail}>
            {requestList(invites, Mail, 'No pending invitations. When a team leader invites you, it appears here.', [
              { action: 'accept', label: 'Accept', variant: 'primary' },
              { action: 'reject', label: 'Decline', variant: 'ghost' },
            ])}
          </Panel>
          <Panel title="Join requests sent" count={joins.length} id="my-join-requests" icon={Send}>
            {requestList(joins, Send, 'No pending join requests.', [{ action: 'cancel', label: 'Cancel', variant: 'ghost' }])}
          </Panel>
        </div>
      </div>
    </>
  );
}
