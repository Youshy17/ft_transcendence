import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router';
import { useMyProfile } from '../api/accountQueries';
import type { ProfileResult } from '../api/accountQueries';
import { PageStatus } from './PageStatus';
import { returnPath } from './returnPath';
import type { SignInState } from './returnPath';
import type { SiteOutlet } from './SiteLayout';

// Use inside RequireAccess. Sends the account to the page that matches its user-service profile.
// The page asked for is kept through onboarding: after the profile is created, the account goes there.
export function RequireProfile({ expect, redirectTo }: { expect: Exclude<ProfileResult['status'], 'disabled'>; redirectTo: string }) {
  const layout = useOutletContext<SiteOutlet | null>();
  const location = useLocation();
  const profile = useMyProfile();

  if (profile.isPending) {
    return <PageStatus title="Loading your account" message="Loading your profile…" loading />;
  }
  if (profile.isError) {
    return <PageStatus title="Account unavailable" message="Your profile could not be loaded. Please try again in a moment." />;
  }
  if (profile.data.status === 'disabled') {
    return <PageStatus title="Account disabled" message="Your account was disabled by an administrator." />;
  }
  if (profile.data.status !== expect) {
    if (expect === 'ready') {
      const state: SignInState = { from: `${location.pathname}${location.search}` };
      return <Navigate to={redirectTo} replace state={state} />;
    }
    return <Navigate to={returnPath(location.state) ?? redirectTo} replace />;
  }

  return <Outlet context={layout} />;
}
