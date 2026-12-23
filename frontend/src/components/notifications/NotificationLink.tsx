import { Bell } from 'lucide-react';
import { Link } from 'react-router';
import { useUnreadCount } from '../../api/notificationQueries';
import { badgeText, unreadLabel } from './notificationModel';

// The public site's bell, for a logged-in visitor: it opens the notifications page.
export function NotificationLink({ onActivate }: { onActivate?: () => void }) {
  const unread = useUnreadCount().data ?? 0;
  return (
    <Link className="relative inline-grid size-11 place-items-center rounded-full text-ink hover:bg-sage focus-visible:outline-offset-2" to="/account/notifications" onClick={onActivate}
      aria-label={unread ? `Notifications: ${unreadLabel(unread)}` : 'Notifications'}>
      <Bell size={19} aria-hidden="true" />
      {unread > 0 && <span className="absolute top-[3px] right-px grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-white bg-[#b4342c] px-1 text-3xs font-extrabold text-white" aria-hidden="true">{badgeText(unread)}</span>}
    </Link>
  );
}
