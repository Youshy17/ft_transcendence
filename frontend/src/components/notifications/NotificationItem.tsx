import type { ReactNode } from 'react';
import { Bell, CalendarClock, Flag, ShieldCheck, Trophy, UserPlus, Users } from 'lucide-react';
import { Link } from 'react-router';
import type { Notification } from '../../api/notificationTypes';
import { publicName } from '../../api/userQueries';
import type { PublicUser } from '../../api/userTypes';
import { timeAgo } from './notificationModel';

// The icon says what a notification is about, from its event name (e.g. "competition.team_request_created").
function NotificationIcon({ type }: { type: string }) {
  if (type.startsWith('user.friend_')) return <UserPlus size={16} />;
  if (type.startsWith('user.')) return <ShieldCheck size={16} />;
  if (type.startsWith('competition.team_')) return <Users size={16} />;
  if (type.startsWith('competition.fixture_')) return <CalendarClock size={16} />;
  if (type.startsWith('competition.')) return <Trophy size={16} />;
  if (type.startsWith('match.')) return <Flag size={16} />;
  return <Bell size={16} />;
}

// One notification: icon, text, who and when. Opening it marks it read.
export function NotificationItem({ notification: n, actor, onOpen, actions }: {
  notification: Notification;
  actor: PublicUser | null | undefined;
  onOpen: (notification: Notification) => void;
  actions?: ReactNode;
}) {
  const by = n.actorId && actor ? `${publicName(actor)} · ` : '';
  const body = (
    <>
      <span className="note-icon" aria-hidden="true"><NotificationIcon type={n.type} /></span>
      <span className="note-copy">
        <span className="note-title">{n.title}</span>
        <span className="note-meta">{by}<time dateTime={n.createdAt}>{timeAgo(n.createdAt)}</time></span>
      </span>
      {!n.read && <span className="note-dot"><span className="visually-hidden">Unread</span></span>}
    </>
  );
  return (
    <li className="note-item" data-read={n.read}>
      {n.link
        ? <Link className="note-main" to={n.link} onClick={() => onOpen(n)}>{body}</Link>
        : <button type="button" className="note-main" onClick={() => onOpen(n)}>{body}</button>}
      {actions && <div className="note-actions">{actions}</div>}
    </li>
  );
}
