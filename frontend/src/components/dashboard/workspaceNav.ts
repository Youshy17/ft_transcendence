import { CircleUserRound, Home, Trophy, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type PrimaryItem = {
  id: 'overview' | 'tournaments' | 'teams' | 'profile';
  label: string;
  desktopLabel?: string;
  icon: LucideIcon;
  to: string;
  end?: boolean;
};

// The four pages in the phone's bottom bar, and at the top of the sidebar.
export const primaryItems: readonly PrimaryItem[] = [
  { id: 'overview', label: 'Overview', icon: Home, to: '/account', end: true },
  { id: 'tournaments', label: 'Tournaments', desktopLabel: 'My tournaments', icon: Trophy, to: '/account/tournaments' },
  { id: 'teams', label: 'Teams', desktopLabel: 'My teams', icon: Users, to: '/account/teams' },
  { id: 'profile', label: 'Profile', desktopLabel: 'Player profile', icon: CircleUserRound, to: '/account/player' },
];

// The create form lives under /account/tournaments but has its own menu item.
export const CREATE_PATH = '/account/tournaments/new';
