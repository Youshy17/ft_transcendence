import { useRef, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { Link } from 'react-router';
import { useNotificationAction, useNotifications, useUnreadCount } from '../../api/notificationQueries';
import type { Notification } from '../../api/notificationTypes';
import { usePublicUsers } from '../../api/userQueries';
import { useMenuFocus } from '../dashboard/useMenuFocus';
import { NotificationItem } from './NotificationItem';
import { badgeText, unreadLabel } from './notificationModel';

const lime = 'focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-lime';
const empty = 'flex items-center gap-2 px-2.5 py-4 text-sm text-muted';

const SHOWN = 6;

// The dashboard's bell sits in a square button, the public site's in a round one.
const triggers = {
  workspace: { className: 'workspace-notification', badge: 'workspace-notification-count' },
  site: {
    className: 'relative inline-grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink hover:bg-sage aria-expanded:bg-sage focus-visible:outline-offset-2',
    badge: 'absolute top-[3px] right-px grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-white bg-[#b4342c] px-1 text-3xs font-extrabold text-white',
  },
};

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
      <div className="flex items-center justify-between gap-2">
        <p className="px-2.5 py-2 text-xs font-bold text-muted">Notifications</p>
        {unread > 0 && (
          <button type="button" className={`min-h-8 cursor-pointer rounded-[6px] border-0 bg-transparent px-2 text-xs font-bold text-green hover:underline ${lime}`} disabled={action.isPending} onClick={() => action.mutate({ kind: 'read-all' })}>
            Mark all as read
          </button>
        )}
      </div>
      {list.isPending ? <p className={empty}>Loading…</p>
        : list.isError ? <p className={empty}>Notifications could not be loaded.</p>
        : items.length === 0 ? <p className={empty}><BellOff size={16} aria-hidden="true" />No notifications yet.</p>
        : (
          <ul className="m-0 grid max-h-[min(60vh,440px)] list-none gap-0.5 overflow-y-auto p-0" role="list">
            {items.map((n) => <NotificationItem key={n.id} notification={n} actor={actors.get(n.actorId ?? '')} onOpen={open} />)}
          </ul>
        )}
      <Link className={`mt-1.5 flex min-h-11 items-center justify-center rounded-[8px] px-2.5 text-sm font-bold text-green no-underline hover:bg-hover-soft hover:underline ${lime}`} to="/account/notifications" onClick={onClose}>
        See all notifications
      </Link>
    </>
  );
}

// The bell: the unread number, and the latest notifications in a panel under it.
// On phones the panel spans the header's width (the wrapper stops being its anchor).
export function NotificationMenu({ variant = 'workspace', onOpen }: { variant?: keyof typeof triggers; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useMenuFocus(open, menuRef, triggerRef, close);
  const unread = useUnreadCount().data ?? 0;
  const trigger = triggers[variant];
  const menuId = `${variant}-notification-menu`;

  return (
    <div className="relative phone:static">
      <button
        ref={triggerRef}
        type="button"
        className={trigger.className}
        aria-label={unread ? `Notifications: ${unreadLabel(unread)}` : 'Notifications'}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((current) => !current);
        }}
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && <span className={trigger.badge} aria-hidden="true">{badgeText(unread)}</span>}
      </button>
      {open && (
        <div
          className="absolute top-[calc(100%+9px)] right-0 z-30 grid w-[min(320px,calc(100vw-24px))] rounded-[12px] border border-edge bg-white p-2.5 text-left text-ink shadow-[0_12px_36px_#17201920] phone:top-[calc(100%+4px)] phone:right-3 phone:left-3 phone:w-auto"
          id={menuId}
          ref={menuRef}
          role="region"
          aria-label="Notifications"
        >
          <LatestNotifications onClose={close} />
        </div>
      )}
    </div>
  );
}
