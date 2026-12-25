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
  terms?: string;
};

export type ActionTarget = { href: string } | { message: string };
export type ShowNotice = (message: string) => void;

export function target(href: string | undefined, message: string): ActionTarget {
  return href ? { href } : { message };
}

// Organizers and admins get the form; players get the page that explains how to become an organizer.
// Guests log in first, then come back to it.
export function organizeTarget(viewer: Viewer, destinations: HomeDestinations): ActionTarget {
  if (viewer.kind === 'loading') return { message: 'Account status is still loading.' };
  return target(destinations.createTournament ?? destinations.login, 'Tournament creation is not connected yet.');
}

// Joining with a team or building one happens on a tournament's page. Guests log in first, then come back.
export function joinTarget(viewer: Viewer, destinations: HomeDestinations): ActionTarget {
  if (viewer.kind === 'loading') return { message: 'Account status is still loading.' };
  return target(destinations.joinTournament ?? destinations.login, 'Tournaments are not connected yet.');
}
