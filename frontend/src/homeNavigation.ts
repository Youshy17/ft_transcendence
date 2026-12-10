// Viewer state controls presentation. Backend services must enforce access to protected actions.
export type Viewer =
  | { kind: 'guest' }
  | { kind: 'loading' }
  | { kind: 'registered' | 'admin'; displayName: string };

// The homepage accepts destinations once the team confirms their routes.
export type HomeDestinations = {
  login?: string;
  signUp?: string;
  account?: string;
  myTournaments?: string;
  adminDashboard?: string;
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

export function organizeTarget(viewer: Viewer, destinations: HomeDestinations): ActionTarget {
  if (viewer.kind === 'loading') return { message: 'Account status is still loading.' };
  if (viewer.kind === 'guest') {
    return target(
      destinations.signUp ?? destinations.login,
      'Log in or sign up to organize a tournament. Account pages are not connected yet.',
    );
  }

  return target(destinations.createTournament, 'Tournament creation is not connected yet.');
}
