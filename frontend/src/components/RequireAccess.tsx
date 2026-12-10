import { Navigate, Outlet, useOutletContext } from 'react-router';
import type { AuthState } from '../auth';
import { PageStatus } from './PageStatus';
import type { SiteOutlet } from './SiteLayout';

export function RequireAccess({ auth, signInPath, adminOnly = false }: { auth: AuthState; signInPath: string; adminOnly?: boolean }) {
  const layout = useOutletContext<SiteOutlet | null>();
  if (auth.status === 'loading') {
    return <PageStatus title="Checking access" message="Checking your account status…" loading />;
  }
  if (auth.status === 'guest') {
    return <Navigate to={signInPath} replace />;
  }
  if (adminOnly && !auth.identity.role.includes('admin')) {
    return <PageStatus title="Access denied" message="This page requires an administrator account." />;
  }
  // The service still checks every protected API request.
  return <Outlet context={layout} />;
}
