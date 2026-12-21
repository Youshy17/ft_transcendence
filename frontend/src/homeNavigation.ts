// Viewer state controls presentation. Backend services must enforce access to protected actions.
export type Viewer =
  | { kind: 'guest' }
  | { kind: 'loading' }
  | { kind: 'registered' | 'admin'; displayName: string; avatarUrl?: string; canOrganize: boolean };

// The homepage accepts destinations once the team confirms their routes.
export type HomeDestinations = {
  login?: string;
  signUp?: string;
  account?: string;
  myTournaments?: string;
  adminDashboard?: string;
  joinTournament?: string;
  tournamentDirectory?: string;
  tournamentDetails?: (id: string) => string | undefined;
  createTournament?: string;
  about?: string;
  contact?: string;
  privacy?: string;
};

export type ActionTarget = { href: string } | { message: string };
export type ShowNotice = (message: string) => void;

export function target(href: string | undefined, message: string): ActionTarget {
  return href ? { href } : { message };
}

export const ORGANIZER_INVITE = 'Organizers create the tournaments: contact a PITCH administrator to become one. '
  + 'Meanwhile, join a tournament with your team or build your own.';

// Admins and organizers create tournaments.
export function organizeTarget(viewer: Viewer, destinations: HomeDestinations): ActionTarget {
  if (viewer.kind === 'loading') return { message: 'Account status is still loading.' };
  if (viewer.kind === 'guest' || !viewer.canOrganize) return { message: ORGANIZER_INVITE };
  return target(destinations.createTournament, 'Tournament creation is not connected yet.');
}

// Joining with a team or building one happens on a tournament's page. Guests log in first, then come back.
export function joinTarget(viewer: Viewer, destinations: HomeDestinations): ActionTarget {
  if (viewer.kind === 'loading') return { message: 'Account status is still loading.' };
  return target(destinations.joinTournament ?? destinations.login, 'Tournaments are not connected yet.');
}
