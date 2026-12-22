import { useRef, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { Link } from 'react-router';
import { useNotificationAction, useNotifications, useUnreadCount } from '../../api/notificationQueries';
import type { Notification } from '../../api/notificationTypes';
import { usePublicUsers } from '../../api/userQueries';
import { useMenuFocus } from '../dashboard/useMenuFocus';
import { NotificationItem } from './NotificationItem';
import { badgeText, unreadLabel } from './notificationModel';
import './notifications.css';

const SHOWN = 6;

function LatestNotifications({ onClose }: { onClose: () => void }) {
  const list = useNotifications();
  const action = useNotificationAction();
  const unread = useUnreadCount().data ?? 0;
  const items = list.data?.pages[0]?.items.slice(0, SHOWN) ?? [];
  const actors = usePublicUsers(items.flatMap((n) => (n.actorId ? [n.actorId] : [])));
  const open = (n: Notification) => {
    if (!n.read) action.mutate({ kind: 'read', id: n.id });
    onClose();
  };

  return (
    <>
      <div className="note-menu-head">
        <p className="workspace-popover-heading">Notifications</p>
        {unread > 0 && (
          <button type="button" className="note-link-button" disabled={action.isPending} onClick={() => action.mutate({ kind: 'read-all' })}>
            Mark all as read
          </button>
        )}
      </div>
      {list.isPending ? <p className="note-empty">Loading…</p>
        : list.isError ? <p className="note-empty">Notifications could not be loaded.</p>
        : items.length === 0 ? <p className="note-empty"><BellOff size={16} aria-hidden="true" />No notifications yet.</p>
        : (
          <ul className="note-list" role="list">
            {items.map((n) => <NotificationItem key={n.id} notification={n} actor={actors.get(n.actorId ?? '')} onOpen={open} />)}
          </ul>
        )}
      <Link className="note-menu-all" to="/account/notifications" onClick={onClose}>See all notifications</Link>
    </>
  );
}

// The dashboard's bell: the unread number, and the latest notifications under it.
export function NotificationMenu() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useMenuFocus(open, menuRef, triggerRef, close);
  const unread = useUnreadCount().data ?? 0;

  return (
    <div className="workspace-popover-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="workspace-notification"
        aria-label={unread ? `Notifications: ${unreadLabel(unread)}` : 'Notifications'}
        aria-expanded={open}
        aria-controls="workspace-notification-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && <span className="workspace-notification-count" aria-hidden="true">{badgeText(unread)}</span>}
      </button>
      {open && (
        <div className="workspace-popover note-menu" id="workspace-notification-menu" ref={menuRef} aria-label="Notifications">
          <LatestNotifications onClose={close} />
        </div>
      )}
    </div>
  );
}
