import App from './App';
import { displayNameFor, useMyProfile } from './api/accountQueries';
import type { AuthState } from './auth';
import { useSession } from './session/sessionContext';

// Connects the router to the live session and the signed-in profile.
export function AppRoot() {
  const { auth, logout } = useSession();
  const profile = useMyProfile();
  const displayName = profile.data?.status === 'ready' ? displayNameFor(profile.data.profile) : undefined;
  const appAuth: AuthState = auth.status === 'authenticated' ? { ...auth, displayName } : auth;

  return <App auth={appAuth} onLogout={() => void logout()} />;
}
