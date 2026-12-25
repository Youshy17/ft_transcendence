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

const lime = 'focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-lime';

// One notification: icon, text, who and when. Opening it marks it read. "page" rows have a border and room for actions.
export function NotificationItem({ notification: n, actor, onOpen, actions, page = false }: {
  notification: Notification;
  actor: PublicUser | null | undefined;
  onOpen: (notification: Notification) => void;
  actions?: ReactNode;
  page?: boolean;
}) {
  const main = `flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 rounded-[10px] border-0 bg-transparent px-2.5 py-[9px] text-left text-inherit no-underline hover:bg-[#00000008] ${lime}`
    + (page ? ' small-phone:gap-2 small-phone:px-2' : '');
  const by = n.actorId && actor ? `${publicName(actor)} · ` : '';
  const body = (
    <>
      <span className={`grid size-8 flex-none place-items-center rounded-full bg-surface text-green ${page ? 'group-data-[read=false]:bg-selected' : 'group-data-[read=false]:bg-white'}`} aria-hidden="true">
        <NotificationIcon type={n.type} />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-sm leading-[1.4] wrap-anywhere group-data-[read=false]:font-bold">{n.title}</span>
        <span className="text-2xs text-muted">{by}<time className="whitespace-nowrap" dateTime={n.createdAt}>{timeAgo(n.createdAt)}</time></span>
      </span>
      {/* The page shows unread with the green edge, so the dot is only in the bell panel. */}
      {!n.read && (page
        ? <span className="visually-hidden">Unread</span>
        : <span className="mt-3 size-2 flex-none rounded-full bg-[#2f9e5b]"><span className="visually-hidden">Unread</span></span>)}
    </>
  );
  return (
    // On the page, unread rows get a green edge and a bold title rather than a coloured background, so a long list stays calm.
    <li className={`group flex items-center gap-1 rounded-[10px] ${page
      ? 'border border-edge bg-white data-[read=false]:border-l-[3px] data-[read=false]:border-l-green'
      : 'data-[read=false]:bg-selected'}`} data-read={n.read}>
      {n.link
        ? <Link className={main} to={n.link} onClick={() => onOpen(n)}>{body}</Link>
        : <button type="button" className={main} onClick={() => onOpen(n)}>{body}</button>}
      {actions && <div className="flex flex-none items-center gap-1 pr-2 small-phone:gap-0 small-phone:pr-1">{actions}</div>}
    </li>
  );
}
