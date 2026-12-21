import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  Bell, ChevronDown, CircleUserRound, ClipboardList, Contact, Home, LogOut, Menu, Settings, ShieldPlus, Trophy, Users, UsersRound, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { AccountPicture } from '../AccountPicture';
import { PitchLogo } from '../PitchLogo';
import { initialsFor } from './dashboardModel';
import './dashboard.css';

type PrimaryItem = {
  id: 'overview' | 'tournaments' | 'teams' | 'profile';
  label: string;
  desktopLabel?: string;
  icon: LucideIcon;
  to: string;
  end?: boolean;
};

const primaryItems: readonly PrimaryItem[] = [
  { id: 'overview', label: 'Overview', icon: Home, to: '/account', end: true },
  { id: 'tournaments', label: 'Tournaments', icon: Trophy, to: '/account/tournaments' },
  { id: 'teams', label: 'Teams', desktopLabel: 'My teams', icon: Users, to: '/account/teams' },
  { id: 'profile', label: 'Profile', desktopLabel: 'Player profile', icon: CircleUserRound, to: '/account/player' },
];

const navClass = ({ isActive }: { isActive: boolean }) => `workspace-nav-item${isActive ? ' workspace-nav-item--active' : ''}`;

const CREATE_PATH = '/account/tournaments/new';

function NavigationItem({ item, mobile = false }: { item: PrimaryItem; mobile?: boolean }) {
  const Icon = item.icon;
  const label = mobile ? item.label : item.desktopLabel ?? item.label;
  // the create form lives under /account/tournaments but has its own menu item
  const creating = useLocation().pathname === CREATE_PATH;
  const className = item.id === 'tournaments' && creating ? 'workspace-nav-item' : navClass;

  return (
    <NavLink className={className} to={item.to} end={item.end}>
      <Icon size={18} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  );
}

// Organizers and admins open the form; everyone else gets the page that explains how to become one.
function CreateTournamentItem({ canOrganize, onActivate }: { canOrganize: boolean; onActivate?: () => void }) {
  return (
    <NavLink className={navClass} to={CREATE_PATH} onClick={onActivate}>
      <ShieldPlus size={18} aria-hidden="true" /><span>{canOrganize ? 'Create tournament' : 'Organize a tournament'}</span>
    </NavLink>
  );
}

function OrganizedItem({ reviewsWaiting, onActivate }: { reviewsWaiting: number; onActivate?: () => void }) {
  return (
    <NavLink className={navClass} to="/account/organizing" onClick={onActivate}>
      <ClipboardList size={18} aria-hidden="true" /><span>Organizing</span>
      <CountBadge count={reviewsWaiting} label={reviewsWaiting === 1 ? 'team to review' : 'teams to review'} />
    </NavLink>
  );
}

function CountBadge({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null;
  return (
    <span className="workspace-nav-count" title={label}>
      {count > 9 ? '9+' : count}
      <span className="visually-hidden"> {label}</span>
    </span>
  );
}

function FriendsItem({ friendRequests, onActivate }: { friendRequests: number; onActivate?: () => void }) {
  return (
    <NavLink className={navClass} to="/account/friends" onClick={onActivate}>
      <Contact size={18} aria-hidden="true" /><span>Friends</span>
      <CountBadge count={friendRequests} label={friendRequests === 1 ? 'friend request' : 'friend requests'} />
    </NavLink>
  );
}

function AdminUsersItem({ onActivate }: { onActivate?: () => void }) {
  return (
    <NavLink className={navClass} to="/account/admin/users" onClick={onActivate}>
      <UsersRound size={18} aria-hidden="true" /><span>Users</span>
    </NavLink>
  );
}

function useMenuFocus(open: boolean, menuRef: RefObject<HTMLDivElement | null>, triggerRef: RefObject<HTMLButtonElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const firstItem = menuRef.current?.querySelector<HTMLElement>('a, button:not(:disabled)');
    firstItem?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close();
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [close, menuRef, open, triggerRef]);
}

function AccountMenu({ displayName, avatarUrl, onLogout }: { displayName: string; avatarUrl: string | undefined; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useMenuFocus(open, menuRef, triggerRef, close);

  return (
    <div className="workspace-popover-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="workspace-account-trigger"
        aria-label={`Account menu for ${displayName}`}
        aria-expanded={open}
        aria-controls="workspace-account-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="workspace-avatar" aria-hidden="true"><AccountPicture url={avatarUrl} letters={initialsFor(displayName)} /></span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="workspace-popover" id="workspace-account-menu" ref={menuRef} aria-label="Account options">
          <p className="workspace-popover-heading">{displayName}</p>
          <Link to="/account/settings" onClick={close}>Settings <Settings size={15} aria-hidden="true" /></Link>
          <Link to="/" onClick={close}>Back to PITCH home <Home size={15} aria-hidden="true" /></Link>
          <button type="button" onClick={() => { close(); onLogout(); }}>Log out <LogOut size={15} aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}

function MoreMenu({ isOrganizer, canOrganize, isAdmin, reviewsWaiting, friendRequests, onLogout }: {
  isOrganizer: boolean; canOrganize: boolean; isAdmin: boolean; reviewsWaiting: number; friendRequests: number; onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useMenuFocus(open, menuRef, triggerRef, close);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`workspace-mobile-item${open ? ' workspace-mobile-item--active' : ''}`}
        aria-expanded={open}
        aria-controls="workspace-more-menu"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
        <span>More</span>
        {!open && friendRequests > 0 && <span className="workspace-notification-count" aria-hidden="true">{friendRequests > 9 ? '9+' : friendRequests}</span>}
      </button>
      {open && (
        <div className="workspace-more-menu" id="workspace-more-menu" ref={menuRef} role="group" aria-label="More workspace options">
          <p className="workspace-popover-heading">More</p>
          <FriendsItem friendRequests={friendRequests} onActivate={close} />
          {isOrganizer && <OrganizedItem reviewsWaiting={reviewsWaiting} onActivate={close} />}
          {isAdmin && <AdminUsersItem onActivate={close} />}
          <CreateTournamentItem canOrganize={canOrganize} onActivate={close} />
          <NavLink className={navClass} to="/account/settings" onClick={close}><Settings size={18} aria-hidden="true" /><span>Settings</span></NavLink>
          <Link className="workspace-nav-item" to="/" onClick={close}><Home size={18} aria-hidden="true" /><span>Back to PITCH home</span></Link>
          <button type="button" className="workspace-nav-item" onClick={() => { close(); onLogout(); }}>
            <LogOut size={18} aria-hidden="true" /><span>Log out</span>
          </button>
        </div>
      )}
    </>
  );
}

type WorkspaceShellProps = {
  displayName: string;
  avatarUrl: string | undefined;
  // organizer pages (admins and organizers)
  isOrganizer: boolean;
  // may create tournaments (admins and organizers)
  canOrganize: boolean;
  // manages users (admin role)
  isAdmin: boolean;
  // teams waiting for approval
  reviewsWaiting: number;
  // friend requests waiting for an answer
  friendRequests: number;
  // Pending invites for this account, shown on the bell.
  pendingInvites: number;
  onLogout: () => void;
  children: ReactNode;
};

export function WorkspaceShell({
  displayName, avatarUrl, isOrganizer, canOrganize, isAdmin, reviewsWaiting, friendRequests, pendingInvites, onLogout, children,
}: WorkspaceShellProps) {
  const inviteLabel = pendingInvites === 1 ? '1 pending team invite' : `${pendingInvites} pending team invites`;

  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#workspace-content">Skip to dashboard content</a>
      <aside className="workspace-sidebar" aria-label="Workspace navigation">
        <PitchLogo href="/" clientSide />
        <nav className="workspace-sidebar-nav" aria-label="Dashboard">
          <div className="workspace-nav-group">
            <p className="workspace-nav-label">Workspace</p>
            <NavigationItem item={primaryItems[0]} />
          </div>
          <div className="workspace-nav-group">
            <p className="workspace-nav-label">Your football</p>
            {primaryItems.slice(1).map((item) => <NavigationItem key={item.id} item={item} />)}
            <FriendsItem friendRequests={friendRequests} />
          </div>
          <div className="workspace-nav-group">
            <p className="workspace-nav-label">{isOrganizer ? 'Organizer' : 'Get involved'}</p>
            {isOrganizer && <OrganizedItem reviewsWaiting={reviewsWaiting} />}
            <CreateTournamentItem canOrganize={canOrganize} />
          </div>
          {isAdmin && (
            <div className="workspace-nav-group">
              <p className="workspace-nav-label">Administration</p>
              <AdminUsersItem />
            </div>
          )}
          <div className="workspace-nav-group">
            <p className="workspace-nav-label">Account</p>
            <NavLink className={navClass} to="/account/settings"><Settings size={18} aria-hidden="true" /><span>Settings</span></NavLink>
          </div>
        </nav>
        <p className="workspace-sidebar-note">Made for the love of football.</p>
      </aside>

      <div className="workspace-main-column">
        <header className="workspace-topbar">
          <div className="workspace-mobile-brand"><PitchLogo href="/" clientSide /></div>
          <Link
            className="workspace-notification"
            to="/account/teams"
            aria-label={pendingInvites ? `Notifications: ${inviteLabel}` : 'Notifications: no pending team invites'}
            title={pendingInvites ? inviteLabel : 'No pending team invites'}
          >
            <Bell size={19} aria-hidden="true" />
            {pendingInvites > 0 && <span className="workspace-notification-count" aria-hidden="true">{pendingInvites > 9 ? '9+' : pendingInvites}</span>}
          </Link>
          <AccountMenu displayName={displayName} avatarUrl={avatarUrl} onLogout={onLogout} />
        </header>
        <main className="workspace-content" id="workspace-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      <nav className="workspace-mobile-nav" aria-label="Mobile workspace navigation">
        {primaryItems.map((item) => <NavigationItem key={item.id} item={item} mobile />)}
        <MoreMenu isOrganizer={isOrganizer} canOrganize={canOrganize} isAdmin={isAdmin} reviewsWaiting={reviewsWaiting}
          friendRequests={friendRequests} onLogout={onLogout} />
      </nav>
    </div>
  );
}
