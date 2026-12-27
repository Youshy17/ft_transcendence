import { CalendarDays, ClipboardList, Flag, Plus, Trophy, Users } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router';
import { useOrganizedTournaments, useTournamentAction } from '../../api/competitionQueries';
import { useCanOrganize, useIsAdmin } from '../../api/queryHelpers';
import type { Tournament, TournamentStatus } from '../../api/competitionTypes';
import { confirmAction, formatDate, formatLabels, tournamentGenderLabels, tournamentStatusLabels, tournamentTone } from '../../components/dashboard/dashboardModel';
import { Badge, Button, ButtonLink, EmptyState, ErrorText, LoadingText, Notice, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';
import type { CreatedTournamentState } from './CreateTournamentPage';

const RUNNING: TournamentStatus[] = ['registration_open', 'registration_closed', 'in_progress'];
const FINISHED: TournamentStatus[] = ['completed', 'cancelled'];

function nextStep(t: Tournament): string {
  switch (t.status) {
    case 'draft': return 'Open registration when you are ready.';
    case 'registration_open':
      return t.teams.pending ? `${t.teams.pending} ${t.teams.pending === 1 ? 'team waits' : 'teams wait'} for your approval.` : 'Waiting for teams to register.';
    case 'registration_closed':
      return t.teams.pending ? `Review ${t.teams.pending} pending ${t.teams.pending === 1 ? 'team' : 'teams'}, then start.` : 'Ready to start.';
    case 'in_progress': return 'Enter the results as the matches are played.';
    case 'completed': return 'Finished.';
    case 'cancelled': return 'Cancelled.';
  }
}

function TournamentRow({ tournament: t }: { tournament: Tournament }) {
  const action = useTournamentAction(t.id);
  const attention = t.teams.pending > 0 && (t.status === 'registration_open' || t.status === 'registration_closed');

  const remove = () => {
    if (confirmAction(`Delete the draft "${t.name}"?`)) action.mutate('delete');
  };

  return (
    <li className="workspace-list-row workspace-list-row--wrap">
      <div className="workspace-list-copy">
        <strong><Link className="workspace-row-link" to={`/account/tournaments/${t.id}`}>{t.name}</Link></strong>
        <span>{formatLabels[t.format]} · {tournamentGenderLabels[t.gender]} · Starts {formatDate(t.startDate)} · {t.teams.approved}/{t.maxTeams} teams</span>
        <span className={attention ? 'workspace-attention' : undefined}>{nextStep(t)}</span>
      </div>
      <div className="workspace-row-actions">
        <Badge tone={tournamentTone[t.status]}>{tournamentStatusLabels[t.status]}</Badge>
        {t.status === 'draft' && (
          <>
            <Button variant="primary" pending={action.isPending && action.variables === 'open'} disabled={action.isPending}
              onClick={() => action.mutate('open')}>Open registration</Button>
            <Button variant="danger" pending={action.isPending && action.variables === 'delete'} disabled={action.isPending}
              onClick={remove}>Delete</Button>
          </>
        )}
        <ButtonLink to={`/account/tournaments/${t.id}`} variant={t.status === 'draft' ? 'ghost' : 'secondary'}>Manage</ButtonLink>
      </div>
      <ErrorText error={action.error} />
    </li>
  );
}

function Section({ title, icon, items, empty }: { title: string; icon: typeof Trophy; items: Tournament[]; empty: string }) {
  return (
    <Panel title={title} count={items.length} icon={icon} id={`organizer-${title.toLowerCase()}`}>
      {items.length ? (
        <ul className="workspace-list" role="list">
          {items.map((t) => <TournamentRow key={t.id} tournament={t} />)}
        </ul>
      ) : <EmptyState icon={icon} compact><p>{empty}</p></EmptyState>}
    </Panel>
  );
}

function CreatedNotice() {
  const state = useLocation().state as CreatedTournamentState | null;
  const created = state?.created;
  if (!created) return null;
  return (
    <Notice>
      <p>
        <strong>{created.name}</strong> is created.{' '}
        {created.opened
          ? 'Registration is open: teams can find it and register now.'
          : created.openError
            ? `It is saved as a draft: ${created.openError}`
            : 'It is saved as a draft. Open registration when you are ready.'}
        {created.coverError && ` Its cover picture could not be saved (${created.coverError}): add it from the tournament's page.`}
      </p>
    </Notice>
  );
}

export default function OrganizerPage() {
  const organized = useOrganizedTournaments();
  const canOrganize = useCanOrganize();
  const isAdmin = useIsAdmin();
  const items = organized.data?.items ?? [];
  const drafts = items.filter((t) => t.status === 'draft');
  const running = items.filter((t) => RUNNING.includes(t.status));
  const finished = items.filter((t) => FINISHED.includes(t.status));
  const pending = running.reduce((sum, t) => sum + t.teams.pending, 0);

  // the create page explains how to become an organizer
  if (!canOrganize) return <Navigate to="/account/tournaments/new" replace />;

  return (
    <>
      <PageHeader
        eyebrow="Organizer"
        title="Organizing"
        subtitle={isAdmin
          ? 'Every tournament on PITCH, from draft to final whistle. As an administrator you run them all.'
          : 'The tournaments you created, from draft to final whistle.'}
        actions={<ButtonLink to="/account/tournaments/new" variant="primary"><Plus size={16} aria-hidden="true" />Create tournament</ButtonLink>}
      />
      <CreatedNotice />
      {organized.isPending ? <LoadingText>Loading the tournaments…</LoadingText> : organized.isError ? (
        <ErrorText error={organized.error} fallback="The tournaments could not be loaded." />
      ) : items.length === 0 ? (
        <Panel title="No tournaments yet" icon={Trophy} className="workspace-panel--narrow">
          <EmptyState icon={Trophy}>
            <p>Create your first tournament: pick a format, set the dates, and invite teams to register.</p>
          </EmptyState>
          <ButtonLink to="/account/tournaments/new" variant="primary"><Plus size={16} aria-hidden="true" />Create tournament</ButtonLink>
        </Panel>
      ) : (
        <>
          <section className={`${ui.card} workspace-stats workspace-stats--compact`} aria-label="Organizing summary">
            <div className="workspace-stat"><span>Running</span><strong>{running.length}</strong></div>
            <div className="workspace-stat"><span>Drafts</span><strong>{drafts.length}</strong></div>
            <div className="workspace-stat"><span>Teams to review</span><strong>{pending}</strong></div>
            <div className="workspace-stat"><span>Finished</span><strong>{finished.length}</strong></div>
          </section>
          <div className="workspace-content-grid">
            <div className="workspace-left-stack">
              <Section title="Running" icon={Flag} items={running} empty="No tournament is running. Open a draft or create a new one." />
              <Section title="Finished" icon={CalendarDays} items={finished} empty="Finished and cancelled tournaments appear here." />
            </div>
            <div className="workspace-right-stack">
              <Section title="Drafts" icon={ClipboardList} items={drafts} empty="No drafts. Players do not see a draft until registration opens." />
              <Panel title="How it works" icon={Users}>
                <ol className="workspace-steps">
                  <li><strong>Open registration.</strong> Teams find the tournament and register.</li>
                  <li><strong>Approve teams.</strong> Accept or reject each team that registers.</li>
                  <li><strong>Start.</strong> Close registration and start: the fixtures are generated for you.</li>
                  <li><strong>Run the matches.</strong> Record goals, cards and substitutions as they happen. Winners move on by themselves until the champion is crowned.</li>
                </ol>
              </Panel>
            </div>
          </div>
        </>
      )}
    </>
  );
}
