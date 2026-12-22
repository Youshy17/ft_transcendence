import { useState } from 'react';
import { Bell, BellOff, Check, Trash2 } from 'lucide-react';
import { useNotificationAction, useNotifications, useUnreadCount } from '../../api/notificationQueries';
import type { NotificationAction } from '../../api/notificationQueries';
import type { Notification } from '../../api/notificationTypes';
import { usePublicUsers } from '../../api/userQueries';
import { Button, EmptyState, ErrorText, LoadingText, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { NotificationItem } from '../../components/notifications/NotificationItem';
import '../../components/notifications/notifications.css';

type Tab = 'all' | 'unread';

export default function NotificationsPage() {
  const [tab, setTab] = useState<Tab>('all');
  const list = useNotifications(tab === 'unread');
  const unread = useUnreadCount().data ?? 0;
  const action = useNotificationAction();
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const actors = usePublicUsers(items.flatMap((n) => (n.actorId ? [n.actorId] : [])));
  const busy = (a: NotificationAction) => action.isPending && JSON.stringify(action.variables) === JSON.stringify(a);
  const open = (n: Notification) => { if (!n.read) action.mutate({ kind: 'read', id: n.id }); };
  const tabs: [Tab, string][] = [['all', 'All'], ['unread', 'Unread']];

  return (
    <>
      <PageHeader eyebrow="Your account" title="Notifications"
        subtitle="Friend requests, team invites, your tournaments and your matches. Read notifications are deleted after 30 days."
        actions={unread > 0 && (
          <Button variant="secondary" pending={busy({ kind: 'read-all' })} disabled={action.isPending} onClick={() => action.mutate({ kind: 'read-all' })}>
            <Check size={15} aria-hidden="true" />Mark all as read
          </Button>
        )} />
      <div className="workspace-tabs" role="tablist" aria-label="Notification lists">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`notes-tab-${id}`} aria-selected={tab === id} aria-controls="notes-panel"
            className="workspace-tab" onClick={() => setTab(id)}>
            {label}
            {id === 'unread' && unread > 0 && <span className="workspace-nav-count">{unread > 99 ? '99+' : unread}</span>}
          </button>
        ))}
      </div>
      <ErrorText error={action.error} fallback="That did not work. Please try again." />
      <div id="notes-panel" role="tabpanel" aria-labelledby={`notes-tab-${tab}`}>
        <Panel title={tab === 'unread' ? 'Unread' : 'All notifications'} icon={Bell}>
          {list.isPending ? <LoadingText />
            : list.isError ? <ErrorText error={list.error} fallback="Notifications could not be loaded." />
            : items.length === 0 ? (
              <EmptyState icon={BellOff}>{tab === 'unread' ? 'You are all caught up.' : 'No notifications yet. They appear here when something happens with your friends, teams, tournaments or matches.'}</EmptyState>
            ) : (
              <ul className="note-list note-list--page" role="list">
                {items.map((n) => (
                  <NotificationItem key={n.id} notification={n} actor={actors.get(n.actorId ?? '')} onOpen={open} actions={(
                    <>
                      {!n.read && (
                        <Button variant="ghost" className="note-icon-button" aria-label={`Mark as read: ${n.title}`} title="Mark as read"
                          pending={busy({ kind: 'read', id: n.id })} disabled={action.isPending}
                          onClick={() => action.mutate({ kind: 'read', id: n.id })}><Check size={16} aria-hidden="true" /></Button>
                      )}
                      <Button variant="ghost" className="note-icon-button" aria-label={`Delete: ${n.title}`} title="Delete" pending={busy({ kind: 'delete', id: n.id })}
                        disabled={action.isPending} onClick={() => action.mutate({ kind: 'delete', id: n.id })}>
                        <Trash2 size={16} aria-hidden="true" />
                      </Button>
                    </>
                  )} />
                ))}
              </ul>
            )}
          {list.hasNextPage && (
            <div className="workspace-button-row">
              <Button variant="secondary" pending={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Show older</Button>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
