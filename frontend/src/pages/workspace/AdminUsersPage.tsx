import { useState } from 'react';
import type { GlobalRole } from '../../auth';
import { Search, ShieldCheck, UsersRound } from 'lucide-react';
import { Navigate } from 'react-router';
import { useAccountId, useIsAdmin } from '../../api/queryHelpers';
import { publicName, useAdminUserAction, useAdminUsers, useAuthAccounts, usePlayerGenders } from '../../api/userQueries';
import type { AdminUserAction, AdminUserFilters, AuthAccount, UserListStatus } from '../../api/userQueries';
import type { PlayerGender, PublicUser } from '../../api/userTypes';
import { confirmAction, genderLabels } from '../../components/dashboard/dashboardModel';
import { PersonRow } from '../../components/dashboard/PersonRow';
import { Badge, Button, EmptyState, ErrorText, LoadingText, Notice, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { OrganizerRequestsPanel } from './OrganizerRequestsPanel';

const roleLabels: Record<GlobalRole, string> = { player: 'Player', organizer: 'Organizer', admin: 'Administrator' };
const extraRoles: readonly GlobalRole[] = ['organizer', 'admin'];
// every account is a player; an admin adds the other roles
const allRoles = (extras: readonly GlobalRole[]): GlobalRole[] => ['player', ...extraRoles.filter((role) => extras.includes(role))];

type Act = { run: (action: AdminUserAction) => void; busy: (action: AdminUserAction) => boolean; pending: boolean };

function RoleControl({ user, account, act }: { user: PublicUser; account: AuthAccount; act: Act }) {
  const [chosen, setChosen] = useState<GlobalRole[]>(account.roles);
  const changed = extraRoles.some((role) => chosen.includes(role) !== account.roles.includes(role));
  const action: AdminUserAction = { kind: 'roles', userId: user.id, roles: allRoles(chosen) };

  const toggle = (role: GlobalRole, on: boolean) => setChosen((now) => (on ? [...now, role] : now.filter((r) => r !== role)));
  const save = () => {
    const newAdmin = chosen.includes('admin') && !account.roles.includes('admin');
    if (newAdmin && !confirmAction(`Make ${publicName(user)} an administrator? They can manage every user and tournament.`)) return;
    act.run(action);
  };

  return (
    <span className="workspace-roles" role="group" aria-label={`Roles of ${publicName(user)}`}>
      {extraRoles.map((role) => (
        <label key={role}>
          <input type="checkbox" checked={chosen.includes(role)} disabled={act.pending} onChange={(event) => toggle(role, event.target.checked)} />
          {roleLabels[role]}
        </label>
      ))}
      {changed && <Button variant="primary" pending={act.busy(action)} disabled={act.pending} onClick={save}>Save roles</Button>}
    </span>
  );
}

// A player's gender, for men's and women's tournaments. The player chooses it once; an admin corrects it here.
function GenderControl({ user, gender, act }: { user: PublicUser; gender: PlayerGender; act: Act }) {
  const [chosen, setChosen] = useState<PlayerGender>(gender);
  const action: AdminUserAction = { kind: 'gender', userId: user.id, gender: chosen };
  const save = () => {
    const question = `Change the gender of ${publicName(user)} to ${genderLabels[chosen].toLowerCase()}? `
      + "It decides which men's and women's tournaments they can join. Teams they are already in stay as they are.";
    if (confirmAction(question)) act.run(action);
  };

  return (
    <span className="inline-flex items-center gap-2">
      <label className="inline-flex items-center gap-1.5 text-sm text-muted">
        Gender
        <select className="min-h-9 cursor-pointer rounded-panel border border-control bg-white px-2 text-sm font-[650] text-ink focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-lime disabled:cursor-not-allowed"
          value={chosen} disabled={act.pending} aria-label={`Gender of ${publicName(user)}`} onChange={(event) => setChosen(event.target.value as PlayerGender)}>
          {Object.entries(genderLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {chosen !== gender && <Button variant="primary" pending={act.busy(action)} disabled={act.pending} onClick={save}>Save gender</Button>}
    </span>
  );
}

function UserRow({ user, account, gender, status, isMe, act }: {
  user: PublicUser;
  account: AuthAccount | undefined;
  gender: PlayerGender | undefined;
  status: UserListStatus;
  isMe: boolean;
  act: Act;
}) {
  const disable: AdminUserAction = { kind: 'disable', userId: user.id };
  const restore: AdminUserAction = { kind: 'restore', userId: user.id };
  const details = account ? `${account.email} · ${account.roles.map((role) => roleLabels[role]).join(', ')}` : undefined;

  if (isMe) return <PersonRow user={user} details={details} actions={<Badge tone="positive">You</Badge>} />;

  return (
    <PersonRow user={user} details={details}
      actions={status === 'active' ? (
        <>
          {/* the key resets the checkboxes when the saved roles change */}
          {account && <RoleControl key={account.roles.join()} user={user} account={account} act={act} />}
          {gender && <GenderControl key={gender} user={user} gender={gender} act={act} />}
          <Button variant="danger" pending={act.busy(disable)} disabled={act.pending}
            onClick={() => {
              if (confirmAction(`Disable ${publicName(user)}? Their profile is hidden everywhere and they are logged out and cannot log in until you restore them.`)) act.run(disable);
            }}>Disable</Button>
        </>
      ) : (
        <Button pending={act.busy(restore)} disabled={act.pending} onClick={() => act.run(restore)}>Restore</Button>
      )} />
  );
}

const sorts = {
  newest: { label: 'Newest first', sort: 'createdAt', order: 'desc' },
  oldest: { label: 'Oldest first', sort: 'createdAt', order: 'asc' },
  'name-asc': { label: 'Username A–Z', sort: 'username', order: 'asc' },
  'name-desc': { label: 'Username Z–A', sort: 'username', order: 'desc' },
} as const satisfies Record<string, { label: string } & Pick<AdminUserFilters, 'sort' | 'order'>>;
type SortId = keyof typeof sorts;

// The lists are for admins only: anyone else is sent back before a request is made.
export default function AdminUsersPage() {
  return useIsAdmin() ? <AdminUsers /> : <Navigate to="/account" replace />;
}

function AdminUsers() {
  const accountId = useAccountId();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<UserListStatus>('active');
  const [page, setPage] = useState(1);
  const [sortId, setSortId] = useState<SortId>('newest');
  const { sort, order } = sorts[sortId];
  const users = useAdminUsers({ search: search.trim() || undefined, status, page, sort, order });
  const items = users.data?.items ?? [];
  const accounts = useAuthAccounts(items.map((user) => user.id));
  const genders = usePlayerGenders(status === 'active' ? items.map((user) => user.id) : []);
  const action = useAdminUserAction();
  const same = (a: AdminUserAction, b: AdminUserAction | undefined) => !!b && JSON.stringify(a) === JSON.stringify(b);
  const act: Act = { run: (a) => action.mutate(a), busy: (a) => action.isPending && same(a, action.variables), pending: action.isPending };
  const pages = users.data ? Math.max(1, Math.ceil(users.data.total / users.data.limit)) : 1;

  return (
    <>
      <PageHeader eyebrow="Administration" title="Users"
        subtitle="Every PITCH profile. Give the organizer or administrator role, correct a player's gender, disable an account or restore it." />
      <OrganizerRequestsPanel />
      <div className="workspace-filters">
        <label className="workspace-search">
          <Search size={16} aria-hidden="true" />
          <span className="visually-hidden">Search users by name or username</span>
          <input type="search" value={search} placeholder="Search by name or username"
            onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        <label className="workspace-select">
          <span>Show</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as UserListStatus); setPage(1); }}>
            <option value="active">Active users</option>
            <option value="deleted">Disabled or deleted</option>
          </select>
        </label>
        <label className="workspace-select">
          <span>Sort by</span>
          <select value={sortId} onChange={(event) => { setSortId(event.target.value as SortId); setPage(1); }}>
            {Object.entries(sorts).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <ErrorText error={action.error} />
      {action.isSuccess && action.variables?.kind === 'roles' && (
        <Notice>Roles saved. They apply when that user reloads the page, or within 15 minutes.</Notice>
      )}
      {action.isSuccess && action.variables?.kind === 'gender' && (
        <Notice>Gender saved. It applies to the next team they create, join or are invited to.</Notice>
      )}
      <Panel title={users.data ? `${status === 'active' ? 'Active users' : 'Disabled or deleted'} (${users.data.total})` : 'Users'} icon={UsersRound}>
        {users.isPending ? <LoadingText>Loading users…</LoadingText> : users.isError ? <ErrorText error={users.error} fallback="The users could not be loaded." /> : items.length === 0 ? (
          <EmptyState icon={UsersRound}><p>{search.trim() ? 'Nobody matches this search.' : 'No users here.'}</p></EmptyState>
        ) : (
          <>
            <ErrorText error={accounts.error} fallback="Emails and roles could not be loaded." />
            <ErrorText error={genders.error} fallback="Player genders could not be loaded." />
            <ul className="workspace-list" role="list" aria-busy={users.isFetching || undefined}>
              {items.map((user) => (
                <UserRow key={user.id} user={user} account={accounts.data?.get(user.id)} gender={genders.data?.get(user.id)} status={status} isMe={user.id === accountId} act={act} />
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
          <li><strong>Organizer.</strong> Also creates tournaments, and runs the ones they created.</li>
          <li><strong>Administrator.</strong> Creates and runs every tournament and manages the users on this page.</li>
        </ul>
      </Panel>
    </>
  );
}
