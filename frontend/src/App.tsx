import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { viewerFor } from './auth';
import type { AuthState } from './auth';
import { AccountLayout, GuestAccountRoutes } from './components/account/AccountLayout';
import { PageStatus } from './components/PageStatus';
import { RequireAccess } from './components/RequireAccess';
import { SiteLayout } from './components/SiteLayout';
import { HomePage } from './pages/HomePage';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ProfileOnboardingPage = lazy(() => import('./pages/ProfileOnboardingPage'));

const destinations = { login: '/login', signUp: '/register', account: '/account', adminDashboard: '/admin' };

export default function App({ auth = { status: 'guest' } }: { auth?: AuthState }) {
  return (
    <Routes>
      <Route element={<AccountLayout />}>
        <Route element={<GuestAccountRoutes auth={auth} accountPath={destinations.account} />}>
          <Route path={destinations.login} element={<LoginPage />} />
          <Route path={destinations.signUp} element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAccess auth={auth} signInPath={destinations.login} />}>
          <Route path="/account/onboarding" element={<ProfileOnboardingPage />} />
        </Route>
      </Route>
      <Route element={<SiteLayout viewer={viewerFor(auth)} destinations={destinations} />}>
        <Route index element={<HomePage />} />
        <Route element={<RequireAccess auth={auth} signInPath={destinations.login} />}>
          <Route path={destinations.account} element={<PageStatus title="My account" message="Account pages will be available in a later milestone." />} />
          <Route element={<RequireAccess auth={auth} signInPath={destinations.login} adminOnly />}>
            <Route path={destinations.adminDashboard} element={<PageStatus title="Admin dashboard" message="Administrator tools will be available in a later milestone." />} />
          </Route>
        </Route>
        <Route path="*" element={<PageStatus title="Page not found" message="This page is unavailable." />} />
      </Route>
    </Routes>
  );
}
