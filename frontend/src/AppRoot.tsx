import App from './App';
import { displayNameFor, useMyProfile } from './api/accountQueries';
import { useLiveNotifications } from './api/notificationSocket';
import { avatarSrc } from './api/userQueries';
import type { AuthState } from './auth';
import { useSession } from './session/sessionContext';

// Connects the router to the live session and the signed-in profile.
export function AppRoot() {
  const { auth, logout } = useSession();
  const profile = useMyProfile();
  useLiveNotifications();
  const mine = profile.data?.status === 'ready' ? profile.data.profile : undefined;
  const appAuth: AuthState = auth.status === 'authenticated' ? { ...auth, displayName: mine && displayNameFor(mine), avatarUrl: avatarSrc(mine?.avatarUrl) } : auth;

  return <App auth={appAuth} onLogout={() => void logout()} />;
}
