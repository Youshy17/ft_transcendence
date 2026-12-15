import { useState } from 'react';
import { Search, ShieldCheck, UsersRound } from 'lucide-react';
import { Navigate } from 'react-router';
import { useAccountId, useIsAdmin } from '../../api/queryHelpers';
import { publicName, useAdminUserAction, useAdminUsers, useAuthAccounts } from '../../api/userQueries';
import type { AdminUserAction, AuthAccount, UserListStatus } from '../../api/userQueries';
import type { PublicUser } from '../../api/userTypes';
import { confirmAction } from '../../components/dashboard/dashboardModel';
import { PersonRow } from '../../components/dashboard/PersonRow';
import { Badge, Button, EmptyState, ErrorText, LoadingText, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';

const roleLabels: Record<AuthAccount['role'], string> = { player: 'Player', organizer: 'Organizer', admin: 'Administrator' };
const roles = Object.keys(roleLabels) as AuthAccount['role'][];

type Act = { run: (action: AdminUserAction) => void; busy: (action: AdminUserAction) => boolean; pending: boolean };

function RoleControl({ user, account, act }: { user: PublicUser; account: AuthAccount; act: Act }) {
  const [role, setRole] = useState(account.role);
  const changed = role !== account.role;
  const action: AdminUserAction = { kind: 'role', userId: user.id, role };

  const save = () => {
    if (role === 'admin' && !confirmAction(`Make ${publicName(user)} an administrator? They can manage every user and tournament.`)) return;
    act.run(action);
  };

  return (
    <span className="workspace-role-select">
      <label className="visually-hidden" htmlFor={`role-${user.id}`}>Role of {publicName(user)}</label>
      <select id={`role-${user.id}`} value={role} disabled={act.pending} onChange={(event) => setRole(event.target.value as AuthAccount['role'])}>
        {roles.map((r) => <option key={r} value={r}>{roleLabels[r]}</option>)}
      </select>
      {changed && <Button variant="primary" pending={act.busy(action)} disabled={act.pending} onClick={save}>Save role</Button>}
    </span>
  );
}

function UserRow({ user, account, status, isMe, act }: {
  user: PublicUser;
  account: AuthAccount | undefined;
  status: UserListStatus;
  isMe: boolean;
  act: Act;
}) {
  const disable: AdminUserAction = { kind: 'disable', userId: user.id };
  const restore: AdminUserAction = { kind: 'restore', userId: user.id };
  const details = account ? `${account.email} · ${roleLabels[account.role]}` : undefined;

  if (isMe) return <PersonRow user={user} details={details} actions={<Badge tone="positive">You</Badge>} />;

  return (
    <PersonRow user={user} details={details}
      actions={status === 'active' ? (
        <>
          {/* the key resets the select when the saved role changes */}
          {account && <RoleControl key={account.role} user={user} account={account} act={act} />}
          <Button variant="danger" pending={act.busy(disable)} disabled={act.pending}
            onClick={() => {
              if (confirmAction(`Disable ${publicName(user)}? Their profile is hidden everywhere and they cannot use the dashboard until you restore them.`)) act.run(disable);
            }}>Disable</Button>
        </>
      ) : (
        <Button pending={act.busy(restore)} disabled={act.pending} onClick={() => act.run(restore)}>Restore</Button>
      )} />
  );
}

export default function AdminUsersPage() {
  const isAdmin = useIsAdmin();
  const accountId = useAccountId();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<UserListStatus>('active');
  const [page, setPage] = useState(1);
  const users = useAdminUsers({ search: search.trim() || undefined, status, page });
  const items = users.data?.items ?? [];
  const accounts = useAuthAccounts(items.map((user) => user.id));
  const action = useAdminUserAction();
  const same = (a: AdminUserAction, b: AdminUserAction | undefined) => !!b && JSON.stringify(a) === JSON.stringify(b);
  const act: Act = { run: (a) => action.mutate(a), busy: (a) => action.isPending && same(a, action.variables), pending: action.isPending };
  const pages = users.data ? Math.max(1, Math.ceil(users.data.total / users.data.limit)) : 1;

  if (!isAdmin) return <Navigate to="/account" replace />;

  return (
    <>
      <PageHeader eyebrow="Administration" title="Users"
        subtitle="Every PITCH profile. Give the organizer or administrator role, disable an account or restore it." />
      <div className="workspace-filters">
        <label className="workspace-search">
          <Search size={16} aria-hidden="true" />
          <span className="visually-hidden">Search users by name or username</span>
          <input type="search" value={search} placeholder="Search by name or username"
            onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        <label className="workspace-select">
          <span className="visually-hidden">Show</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as UserListStatus); setPage(1); }}>
            <option value="active">Active users</option>
            <option value="deleted">Disabled or deleted</option>
          </select>
        </label>
      </div>
      <ErrorText error={action.error} />
      {action.isSuccess && action.variables?.kind === 'role' && (
        <p className="workspace-card workspace-notice" role="status">Role saved. It applies when that user next signs in, or within 15 minutes.</p>
      )}
      <Panel title={users.data ? `${status === 'active' ? 'Active users' : 'Disabled or deleted'} (${users.data.total})` : 'Users'} icon={UsersRound}>
        {users.isPending ? <LoadingText>Loading users…</LoadingText> : users.isError ? <ErrorText error={users.error} fallback="The users could not be loaded." /> : items.length === 0 ? (
          <EmptyState icon={UsersRound}><p>{search.trim() ? 'Nobody matches this search.' : 'No users here.'}</p></EmptyState>
        ) : (
          <>
            <ErrorText error={accounts.error} fallback="Emails and roles could not be loaded." />
            <ul className="workspace-list" role="list" aria-busy={users.isFetching || undefined}>
              {items.map((user) => (
                <UserRow key={user.id} user={user} account={accounts.data?.get(user.id)} status={status} isMe={user.id === accountId} act={act} />
              ))}
            </ul>
            {pages > 1 && (
              <nav className="workspace-pagination" aria-label="User pages">
                <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <span className="workspace-muted-label">Page {page} of {pages}</span>
                <Button disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </nav>
            )}
          </>
        )}
      </Panel>
      <Panel title="What each role can do" icon={ShieldCheck}>
        <ul className="workspace-steps">
          <li><strong>Player.</strong> Every account: builds teams, joins tournaments, adds friends.</li>
          <li><strong>Organizer.</strong> Saved now; tournaments still need an administrator until competition-service supports organizers.</li>
          <li><strong>Administrator.</strong> Creates and runs every tournament and manages the users on this page.</li>
        </ul>
      </Panel>
    </>
  );
}
