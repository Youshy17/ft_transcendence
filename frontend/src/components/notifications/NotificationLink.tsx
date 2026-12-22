import { Bell } from 'lucide-react';
import { Link } from 'react-router';
import { useUnreadCount } from '../../api/notificationQueries';
import { badgeText, unreadLabel } from './notificationModel';
import './notifications.css';

// The public site's bell, for a logged-in visitor: it opens the notifications page.
export function NotificationLink({ onActivate }: { onActivate?: () => void }) {
  const unread = useUnreadCount().data ?? 0;
  return (
    <Link className="nav-bell" to="/account/notifications" onClick={onActivate}
      aria-label={unread ? `Notifications: ${unreadLabel(unread)}` : 'Notifications'}>
      <Bell size={19} aria-hidden="true" />
      {unread > 0 && <span className="nav-bell-count" aria-hidden="true">{badgeText(unread)}</span>}
    </Link>
  );
}
