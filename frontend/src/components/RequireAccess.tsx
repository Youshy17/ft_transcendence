import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router';
import type { AuthState } from '../auth';
import { PageStatus } from './PageStatus';
import type { SignInState } from './returnPath';
import type { SiteOutlet } from './SiteLayout';

export function RequireAccess({ auth, signInPath, adminOnly = false }: { auth: AuthState; signInPath: string; adminOnly?: boolean }) {
  const layout = useOutletContext<SiteOutlet | null>();
  const location = useLocation();
  if (auth.status === 'loading') {
    return <PageStatus title="Checking access" message="Checking your account status…" loading />;
  }
  if (auth.status === 'guest') {
    const state: SignInState = { from: `${location.pathname}${location.search}` };
    return <Navigate to={signInPath} replace state={state} />;
  }
  if (adminOnly && !auth.identity.roles.includes('admin')) {
    return <PageStatus title="Access denied" message="This page requires an administrator account." />;
  }
  // The service still checks every protected API request.
  return <Outlet context={layout} />;
}
