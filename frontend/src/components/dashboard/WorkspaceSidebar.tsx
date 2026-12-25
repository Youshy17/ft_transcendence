import { useState } from 'react';
import type { FocusEvent, MouseEvent, ReactNode } from 'react';
import { ClipboardList, Contact, PanelLeftClose, PanelLeftOpen, Settings, ShieldPlus, UsersRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { PitchLogo } from '../PitchLogo';
import { useSidebarCollapsed } from './useSidebarCollapsed';
import { CREATE_PATH, primaryItems } from './workspaceNav';

// Icons only: the name of the item under the pointer or keyboard focus shows next to it.
type Tip = { label: string; top: number };
type ShowTip = (label: string, target: HTMLElement) => void;

const itemBase = 'relative flex min-h-[46px] w-full min-w-0 cursor-pointer items-center rounded-[9px] border-0 py-2 text-sm no-underline transition-colors focus-visible:outline-offset-[-3px]';
const itemOpen = 'gap-[11px] px-[11px] text-left';
const itemIcons = 'justify-center px-0';
const itemIdle = 'bg-transparent font-semibold text-[#3f4941] hover:bg-[#f4f6ef] hover:text-ink';
const itemActive = 'bg-selected font-[750] text-positive';

function tipEvents(collapsed: boolean, label: string, showTip: ShowTip, hideTip: () => void) {
  if (!collapsed) return {};
  const show = (event: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => showTip(label, event.currentTarget);
  return { onMouseEnter: show, onFocus: show, onMouseLeave: hideTip, onBlur: hideTip };
}

function SidebarLink({ to, end, icon: Icon, label, count = 0, countLabel = '', inactive = false, collapsed, showTip, hideTip }: {
  to: string;
  end?: boolean;
  icon: LucideIcon;
  label: string;
  // things waiting, e.g. friend requests
  count?: number;
  countLabel?: string;
  // the page is under this link's path but has its own item
  inactive?: boolean;
  collapsed: boolean;
  showTip: ShowTip;
  hideTip: () => void;
}) {
  const waiting = count > 0 ? `${count} ${countLabel}` : '';
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `${itemBase} ${collapsed ? itemIcons : itemOpen} ${isActive && !inactive ? itemActive : itemIdle}`}
      {...tipEvents(collapsed, waiting ? `${label} · ${waiting}` : label, showTip, hideTip)}
    >
      <Icon size={18} className="flex-none text-green" aria-hidden="true" />
      <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>
        {label}{waiting && <span className="sr-only">, {waiting}</span>}
      </span>
      {count > 0 && (collapsed
        ? <span className="absolute top-[9px] right-[15px] size-2.5 rounded-full border-2 border-white bg-[#d39b16]" aria-hidden="true" />
        : <span className="grid h-5 min-w-5 flex-none place-items-center rounded-full bg-warning-soft px-1.5 text-2xs font-extrabold text-warning" aria-hidden="true">{count > 9 ? '9+' : count}</span>)}
    </NavLink>
  );
}

function Group({ label, first = false, collapsed, children }: { label: string; first?: boolean; collapsed: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <p className={collapsed ? 'sr-only' : 'mb-[5px] px-[11px] text-2xs font-extrabold tracking-[0.09em] text-muted uppercase'}>{label}</p>
      {collapsed && !first && <span className="mx-auto mb-1 h-px w-8 bg-divider" aria-hidden="true" />}
      {children}
    </div>
  );
}

export function WorkspaceSidebar({ isOrganizer, canOrganize, isAdmin, reviewsWaiting, friendRequests }: {
  isOrganizer: boolean; canOrganize: boolean; isAdmin: boolean; reviewsWaiting: number; friendRequests: number;
}) {
  const { collapsed, toggle } = useSidebarCollapsed();
  const [tip, setTip] = useState<Tip | null>(null);
  const creating = useLocation().pathname === CREATE_PATH;
  const showTip: ShowTip = (label, target) => {
    const box = target.getBoundingClientRect();
    setTip({ label, top: box.top + box.height / 2 });
  };
  const hideTip = () => setTip(null);
  const link = { collapsed, showTip, hideTip };
  const toggleLabel = collapsed ? 'Expand menu' : 'Collapse menu';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      id="workspace-sidebar"
      aria-label="Workspace navigation"
      className={`sticky top-0 flex h-svh flex-none flex-col gap-6 border-r border-edge bg-white pt-[22px] pb-4 transition-[width,padding] duration-200 motion-reduce:transition-none phone:hidden ${collapsed ? 'w-[76px] px-3' : 'w-[244px] px-[17px]'}`}
    >
      <div className={`flex [&_.logo]:min-h-11 ${collapsed ? 'justify-center [&_.logo>span]:sr-only' : ''}`}>
        <PitchLogo href="/" clientSide />
      </div>

      {/* scrolls when the window is short or zoomed in, so no item is ever out of reach */}
      <nav className="-mx-1 flex min-h-0 flex-1 flex-col gap-[23px] overflow-x-hidden overflow-y-auto px-1 [scrollbar-color:#cfd7cb_transparent] [scrollbar-width:thin]" aria-label="Dashboard" onScroll={hideTip}>
        <Group label="Workspace" first collapsed={collapsed}>
          <SidebarLink to={primaryItems[0].to} end icon={primaryItems[0].icon} label={primaryItems[0].label} {...link} />
        </Group>
        <Group label="Your football" collapsed={collapsed}>
          {primaryItems.slice(1).map((item) => (
            <SidebarLink key={item.id} to={item.to} icon={item.icon} label={item.desktopLabel ?? item.label} inactive={item.id === 'tournaments' && creating} {...link} />
          ))}
          <SidebarLink to="/account/friends" icon={Contact} label="Friends" count={friendRequests} countLabel={friendRequests === 1 ? 'friend request' : 'friend requests'} {...link} />
        </Group>
        <Group label={isOrganizer ? 'Organizer' : 'Get involved'} collapsed={collapsed}>
          {isOrganizer && (
            <SidebarLink to="/account/organizing" icon={ClipboardList} label="Organizing" count={reviewsWaiting} countLabel={reviewsWaiting === 1 ? 'team to review' : 'teams to review'} {...link} />
          )}
          <SidebarLink to={CREATE_PATH} icon={ShieldPlus} label={canOrganize ? 'Create tournament' : 'Organize a tournament'} {...link} />
        </Group>
        {isAdmin && (
          <Group label="Administration" collapsed={collapsed}>
            <SidebarLink to="/account/admin/users" icon={UsersRound} label="Users" {...link} />
          </Group>
        )}
        <Group label="Account" collapsed={collapsed}>
          <SidebarLink to="/account/settings" icon={Settings} label="Settings" {...link} />
        </Group>
      </nav>

      <div className="grid gap-2 border-t border-edge pt-3">
        <button
          type="button"
          className={`${itemBase} ${collapsed ? itemIcons : itemOpen} ${itemIdle}`}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          aria-controls="workspace-sidebar"
          onClick={() => { hideTip(); toggle(); }}
          {...tipEvents(collapsed, toggleLabel, showTip, hideTip)}
        >
          <ToggleIcon size={18} className="flex-none text-green" aria-hidden="true" />
          {!collapsed && <span>{toggleLabel}</span>}
        </button>
        {!collapsed && <p className="px-[11px] text-xs text-muted">Made for the love of football.</p>}
      </div>

      {collapsed && tip && (
        <span
          className="pointer-events-none fixed left-[84px] z-40 -translate-y-1/2 rounded-[6px] bg-deep px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-button-hover"
          style={{ top: tip.top }}
          aria-hidden="true"
        >
          {tip.label}
        </span>
      )}
    </aside>
  );
}
