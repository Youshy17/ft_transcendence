import { Check, Inbox, X } from 'lucide-react';
import { apiErrorText } from '../../api/errors';
import { useDecideOrganizerRequest, useOrganizerRequests } from '../../api/organizerRequests';
import type { OrganizerRequest } from '../../api/organizerRequests';
import { Button, EmptyState, ErrorText, Notice, Panel } from '../../components/dashboard/WorkspaceUi';
import { confirmAction, formatDate } from '../../components/dashboard/dashboardModel';

function RequestRow({ request, decide }: { request: OrganizerRequest; decide: ReturnType<typeof useDecideOrganizerRequest> }) {
  const busy = decide.isPending && decide.variables?.id === request.id;
  const answer = (status: 'approved' | 'declined') => {
    if (status === 'declined' && !confirmAction(`Decline the request of ${request.fullName}?`)) return;
    decide.mutate({ id: request.id, status });
  };
  return (
    <li className="grid gap-3 border-b border-divider py-4 last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <strong className="text-base wrap-anywhere">{request.fullName}</strong>
        <span className="text-xs text-muted">Sent {formatDate(request.createdAt)}</span>
      </div>
      <a className="-mt-2 w-fit text-sm font-semibold text-green underline underline-offset-3 wrap-anywhere" href={`mailto:${request.email}`}>{request.email}</a>
      <details className="group rounded-[10px] bg-surface px-3.5 py-3 text-sm leading-[1.6]">
        <summary className="cursor-pointer font-semibold text-ink marker:text-muted">Motivation letter</summary>
        <p className="mt-2 whitespace-pre-line text-ink-soft wrap-anywhere">{request.motivation}</p>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" pending={busy && decide.variables?.status === 'approved'} disabled={decide.isPending} onClick={() => answer('approved')}>
          <Check size={16} aria-hidden="true" />Make organizer
        </Button>
        <Button variant="ghost" pending={busy && decide.variables?.status === 'declined'} disabled={decide.isPending} onClick={() => answer('declined')}>
          <X size={16} aria-hidden="true" />Decline
        </Button>
      </div>
    </li>
  );
}

// The requests for the organizer role that wait for an answer. Hidden while user-service has no such route.
export function OrganizerRequestsPanel() {
  const requests = useOrganizerRequests('pending');
  const decide = useDecideOrganizerRequest();
  if (requests.isPending || requests.data === null) return null;

  const items = requests.data?.items ?? [];
  return (
    <Panel title="Organizer requests" icon={Inbox} count={items.length || undefined}>
      {requests.isError ? <ErrorText error={requests.error} fallback="The requests could not be loaded." /> : (
        <>
          {decide.isSuccess && (
            <Notice>{decide.data.status === 'approved' ? `${decide.data.fullName} is now an organizer. It applies when they log in again, or within 15 minutes.` : `The request of ${decide.data.fullName} was declined.`}</Notice>
          )}
          {decide.isError && <p className="text-sm text-danger" role="alert">{apiErrorText(decide.error, 'The answer could not be saved. Please try again.')}</p>}
          {items.length === 0
            ? <EmptyState icon={Inbox} compact><p>No requests waiting. New ones from the Contact page show up here.</p></EmptyState>
            : <ul className="m-0 list-none p-0">{items.map((request) => <RequestRow key={request.id} request={request} decide={decide} />)}</ul>}
        </>
      )}
    </Panel>
  );
}
