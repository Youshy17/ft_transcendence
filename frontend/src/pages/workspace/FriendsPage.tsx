import { useState } from 'react';
import type { ReactNode } from 'react';
import { Ban, Search, UserPlus, Users } from 'lucide-react';
import {
  publicName, useBlockedUsers, useFriendAction, useFriends, useIncomingFriendRequests, useOutgoingFriendRequests,
  usePublicUsers, useRelationship, useUserSearch,
} from '../../api/userQueries';
import type { FriendAction } from '../../api/userQueries';
import { useAccountId } from '../../api/queryHelpers';
import type { FriendRequest, PublicUser } from '../../api/userTypes';
import { confirmAction, formatDate } from '../../components/dashboard/dashboardModel';
import { PersonRow } from '../../components/dashboard/PersonRow';
import { Badge, Button, EmptyState, ErrorText, LoadingText, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';

type Tab = 'friends' | 'incoming' | 'outgoing' | 'blocked';

// One mutation for the page: buttons show which action is running.
type Act = { run: (action: FriendAction) => void; busy: (action: FriendAction) => boolean; pending: boolean };

function useAct(): Act & { error: unknown } {
  const action = useFriendAction();
  const same = (a: FriendAction, b: FriendAction | undefined) => !!b && JSON.stringify(a) === JSON.stringify(b);
  return {
    run: (a) => action.mutate(a),
    busy: (a) => action.isPending && same(a, action.variables),
    pending: action.isPending,
    error: action.error,
  };
}

function ActButton({ act, action, variant, confirm, children }: {
  act: Act;
  action: FriendAction;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  confirm?: string;
  children: ReactNode;
}) {
  return (
    <Button variant={variant} pending={act.busy(action)} disabled={act.pending}
      onClick={() => { if (!confirm || confirmAction(confirm)) act.run(action); }}>
      {children}
    </Button>
  );
}

function ListState({ query, empty, children }: {
  query: { isPending: boolean; isError: boolean; error: unknown };
  empty: boolean;
  children: ReactNode;
}) {
  if (query.isPending) return <LoadingText />;
  if (query.isError) return <ErrorText error={query.error} />;
  if (empty) return <>{children}</>;
  return null;
}

function FriendsList({ act }: { act: Act }) {
  const friends = useFriends();
  const items = friends.data?.items ?? [];
  return (
    <>
      <ListState query={friends} empty={items.length === 0}>
        <EmptyState icon={Users}><p>No friends yet. Find people on the right and send a request.</p></EmptyState>
      </ListState>
      {items.length > 0 && (
        <ul className="workspace-list" role="list">
          {items.map(({ friend, since, online }) => (
            <PersonRow key={friend.id} user={friend}
              details={(
                <>
                  <span className="workspace-presence" data-online={online}>{online ? 'Online' : 'Offline'}</span>
                  {since && ' · '}
                  {since && `Friends since ${formatDate(since)}`}
                </>
              )}
              actions={(
                <>
                  <ActButton act={act} action={{ kind: 'unfriend', userId: friend.id }} variant="ghost"
                    confirm={`Remove ${publicName(friend)} from your friends?`}>Remove</ActButton>
                  <ActButton act={act} action={{ kind: 'block', userId: friend.id }} variant="danger"
                    confirm={`Block ${publicName(friend)}? They are removed from your friends and cannot send you requests.`}>Block</ActButton>
                </>
              )} />
          ))}
        </ul>
      )}
    </>
  );
}

// The answers include the other person; when one is missing it is read by id.
function useOther(requests: FriendRequest[], side: 'requester' | 'addressee') {
  const missing = requests.filter((r) => !r[side]).map((r) => (side === 'requester' ? r.requesterId : r.addresseeId));
  const loaded = usePublicUsers(missing);
  return (r: FriendRequest): PublicUser | null | undefined => r[side] ?? loaded.get(side === 'requester' ? r.requesterId : r.addresseeId);
}

function IncomingList({ act }: { act: Act }) {
  const incoming = useIncomingFriendRequests();
  const items = incoming.data?.items ?? [];
  const other = useOther(items, 'requester');
  return (
    <>
      <ListState query={incoming} empty={items.length === 0}>
        <EmptyState icon={UserPlus}><p>No friend requests waiting for you.</p></EmptyState>
      </ListState>
      {items.length > 0 && (
        <ul className="workspace-list" role="list">
          {items.map((r) => (
            <PersonRow key={r.id} user={other(r)} details={`Sent ${formatDate(r.createdAt)}`}
              actions={(
                <>
                  <ActButton act={act} action={{ kind: 'accept', requestId: r.id }} variant="primary">Accept</ActButton>
                  <ActButton act={act} action={{ kind: 'reject', requestId: r.id }} variant="ghost">Decline</ActButton>
                </>
              )} />
          ))}
        </ul>
      )}
    </>
  );
}

function OutgoingList({ act }: { act: Act }) {
  const outgoing = useOutgoingFriendRequests();
  const items = outgoing.data?.items ?? [];
  const other = useOther(items, 'addressee');
  return (
    <>
      <ListState query={outgoing} empty={items.length === 0}>
        <EmptyState icon={UserPlus}><p>You have no requests waiting for an answer.</p></EmptyState>
      </ListState>
      {items.length > 0 && (
        <ul className="workspace-list" role="list">
          {items.map((r) => (
            <PersonRow key={r.id} user={other(r)} details={`Sent ${formatDate(r.createdAt)}`}
              actions={<ActButton act={act} action={{ kind: 'cancel', requestId: r.id }} variant="ghost">Cancel request</ActButton>} />
          ))}
        </ul>
      )}
    </>
  );
}

function BlockedList({ act }: { act: Act }) {
  const blocked = useBlockedUsers();
  const items = blocked.data?.items ?? [];
  return (
    <>
      <ListState query={blocked} empty={items.length === 0}>
        <EmptyState icon={Ban}><p>You have not blocked anyone.</p></EmptyState>
      </ListState>
      {items.length > 0 && (
        <ul className="workspace-list" role="list">
          {items.map(({ blockedUser, blockedAt }) => (
            <PersonRow key={blockedUser.id} user={blockedUser} details={blockedAt ? `Blocked ${formatDate(blockedAt)}` : undefined}
              actions={<ActButton act={act} action={{ kind: 'unblock', userId: blockedUser.id }} variant="ghost">Unblock</ActButton>} />
          ))}
        </ul>
      )}
    </>
  );
}

// The buttons for one search result depend on where the two people stand.
function RelationshipActions({ user, act }: { user: PublicUser; act: Act }) {
  const relationship = useRelationship(user.id);
  if (relationship.isPending) return <span className="workspace-muted-label">…</span>;
  if (relationship.isError) return <span className="workspace-muted-label">Unavailable</span>;
  const r = relationship.data;
  switch (r.status) {
    case 'friends':
      return <Badge tone="positive">Friends</Badge>;
    case 'blocked_by_me':
      return <ActButton act={act} action={{ kind: 'unblock', userId: user.id }} variant="ghost">Unblock</ActButton>;
    case 'pending_outgoing':
      return <ActButton act={act} action={{ kind: 'cancel', requestId: r.requestId }} variant="ghost">Cancel request</ActButton>;
    case 'pending_incoming':
      return (
        <>
          <ActButton act={act} action={{ kind: 'accept', requestId: r.requestId }} variant="primary">Accept</ActButton>
          <ActButton act={act} action={{ kind: 'reject', requestId: r.requestId }} variant="ghost">Decline</ActButton>
        </>
      );
    case 'none':
      if (r.cooldownUntil) return <span className="workspace-muted-label">You can ask again after {formatDate(r.cooldownUntil)}</span>;
      return (
        <>
          <ActButton act={act} action={{ kind: 'send', userId: user.id }} variant="primary">Add friend</ActButton>
          <ActButton act={act} action={{ kind: 'block', userId: user.id }} variant="ghost"
            confirm={`Block ${publicName(user)}? They cannot send you requests.`}>Block</ActButton>
        </>
      );
  }
}

function FindPeople({ act }: { act: Act }) {
  const [term, setTerm] = useState('');
  const search = useUserSearch(term);
  const accountId = useAccountId();
  const results = search.data?.items.filter((user) => user.id !== accountId) ?? [];

  return (
    <Panel title="Find people" icon={Search}>
      <div className="workspace-invite">
        <label className="workspace-search">
          <Search size={16} aria-hidden="true" />
          <span className="visually-hidden">Search people by name or username</span>
          <input type="search" value={term} placeholder="Search by name or username" onChange={(event) => setTerm(event.target.value)} />
        </label>
        {term.trim().length < 2 ? (
          <p className={ui.panelText}>Type at least 2 characters.</p>
        ) : search.isPending ? <LoadingText rows={2}>Searching…</LoadingText> : search.isError ? <ErrorText error={search.error} /> : results.length === 0 ? (
          <p className={ui.panelText}>Nobody found.</p>
        ) : (
          <ul className="workspace-list" role="list">
            {results.map((user) => (
              <PersonRow key={user.id} user={user} details={user.nationality} actions={<RelationshipActions user={user} act={act} />} />
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

export default function FriendsPage() {
  const [tab, setTab] = useState<Tab>('friends');
  const act = useAct();
  const counts: Record<Tab, number | undefined> = {
    friends: useFriends().data?.total,
    incoming: useIncomingFriendRequests().data?.total,
    outgoing: useOutgoingFriendRequests().data?.total,
    blocked: useBlockedUsers().data?.total,
  };
  const tabs: [Tab, string][] = [['friends', 'Friends'], ['incoming', 'Requests'], ['outgoing', 'Sent'], ['blocked', 'Blocked']];
  const titles: Record<Tab, string> = { friends: 'Your friends', incoming: 'Friend requests', outgoing: 'Requests you sent', blocked: 'Blocked people' };

  return (
    <>
      <PageHeader eyebrow="Your football" title="Friends" subtitle="The people you play with. Friends see when you are online." />
      <div className="workspace-tabs" role="tablist" aria-label="Friends lists">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`friends-tab-${id}`} aria-selected={tab === id} aria-controls="friends-panel"
            className="workspace-tab" onClick={() => setTab(id)}>
            {label}
            {counts[id] ? <span className={id === 'incoming' ? 'workspace-nav-count' : 'workspace-muted-label'}>{counts[id]}</span> : null}
          </button>
        ))}
      </div>
      <ErrorText error={act.error} />
      <div className="workspace-content-grid">
        <div className="workspace-left-stack" id="friends-panel" role="tabpanel" aria-labelledby={`friends-tab-${tab}`}>
          <Panel title={titles[tab]} icon={tab === 'blocked' ? Ban : Users}>
            {tab === 'friends' && <FriendsList act={act} />}
            {tab === 'incoming' && <IncomingList act={act} />}
            {tab === 'outgoing' && <OutgoingList act={act} />}
            {tab === 'blocked' && <BlockedList act={act} />}
          </Panel>
        </div>
        <div className="workspace-right-stack">
          <FindPeople act={act} />
        </div>
      </div>
    </>
  );
}
