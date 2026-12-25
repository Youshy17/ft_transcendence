import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { viewerFor } from './auth';
import type { AuthState } from './auth';
import { AccountLayout, GuestAccountRoutes } from './components/account/AccountLayout';
import { PageStatus } from './components/PageStatus';
import { RequireAccess } from './components/RequireAccess';
import { RequireProfile } from './components/RequireProfile';
import { CREATE_TOURNAMENT_PATH } from './components/returnPath';
import { SiteLayout } from './components/SiteLayout';
import { HomePage } from './pages/HomePage';

const MatchesPage = lazy(() => import('./pages/matches/MatchesPage'));
const MatchPage = lazy(() => import('./pages/matches/MatchPage'));
const PublicTournamentsPage = lazy(() => import('./pages/tournaments/TournamentsPage'));
const PublicTournamentPage = lazy(() => import('./pages/tournaments/TournamentPage'));
const AboutPage = lazy(() => import('./pages/info/AboutPage'));
const ContactPage = lazy(() => import('./pages/info/ContactPage'));
const PrivacyPage = lazy(() => import('./pages/info/PrivacyPage'));
const TermsPage = lazy(() => import('./pages/info/TermsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const TwoFactorPage = lazy(() => import('./pages/TwoFactorPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ProfileOnboardingPage = lazy(() => import('./pages/ProfileOnboardingPage'));
const WorkspaceLayout = lazy(() => import('./pages/workspace/WorkspaceLayout'));
const AccountDashboardPage = lazy(() => import('./pages/AccountDashboardPage'));
const TournamentsPage = lazy(() => import('./pages/workspace/TournamentsPage'));
const TournamentDetailPage = lazy(() => import('./pages/workspace/TournamentDetailPage'));
const CreateTournamentPage = lazy(() => import('./pages/workspace/CreateTournamentPage'));
const OrganizerPage = lazy(() => import('./pages/workspace/OrganizerPage'));
const MyTeamsPage = lazy(() => import('./pages/workspace/MyTeamsPage'));
const TeamPage = lazy(() => import('./pages/workspace/TeamPage'));
const PlayerProfilePage = lazy(() => import('./pages/workspace/PlayerProfilePage'));
const SettingsPage = lazy(() => import('./pages/workspace/SettingsPage'));
const FriendsPage = lazy(() => import('./pages/workspace/FriendsPage'));
const NotificationsPage = lazy(() => import('./pages/workspace/NotificationsPage'));
const AdminUsersPage = lazy(() => import('./pages/workspace/AdminUsersPage'));
const MatchControlPage = lazy(() => import('./pages/workspace/MatchControlPage'));

const destinations = {
  login: '/login',
  signUp: '/register',
  account: '/account',
  adminDashboard: '/account/admin/users',
  myTournaments: '/account/teams',
  joinTournament: '/tournaments',
  tournamentDirectory: '/tournaments',
  tournamentDetails: (id: string) => `/tournaments/${id}`,
  createTournament: CREATE_TOURNAMENT_PATH,
  about: '/about',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
};
const onboardingPath = '/account/onboarding';

type AppProps = { auth?: AuthState; onLogout?: () => void };

export default function App({ auth = { status: 'guest' }, onLogout }: AppProps) {
  return (
    <Routes>
      <Route element={<AccountLayout />}>
        <Route element={<GuestAccountRoutes auth={auth} accountPath={destinations.account} />}>
          <Route path={destinations.login} element={<LoginPage />} />
          <Route path="/login/2fa" element={<TwoFactorPage />} />
          <Route path="/register/verify" element={<TwoFactorPage purpose="verify_email" />} />
          <Route path={destinations.signUp} element={<RegisterPage />} />
          {/* Google log-ins come back here with the refresh cookie set: restoring the session signs them in */}
          <Route path="/auth/callback" element={<Navigate to="/login?error=oauth_failed" replace />} />
        </Route>
        <Route element={<RequireAccess auth={auth} signInPath={destinations.login} />}>
          <Route element={<RequireProfile expect="missing" redirectTo={destinations.account} />}>
            <Route path={onboardingPath} element={<ProfileOnboardingPage />} />
          </Route>
        </Route>
      </Route>
      <Route element={<RequireAccess auth={auth} signInPath={destinations.login} />}>
        <Route element={<RequireProfile expect="ready" redirectTo={onboardingPath} />}>
          <Route
            path={destinations.account}
            element={(
              <Suspense fallback={<PageStatus title="Loading" message="Loading your dashboard…" loading />}>
                <WorkspaceLayout />
              </Suspense>
            )}
          >
            <Route index element={<AccountDashboardPage />} />
            <Route path="tournaments" element={<TournamentsPage />} />
            <Route path="tournaments/new" element={<CreateTournamentPage />} />
            <Route path="tournaments/:tournamentId" element={<TournamentDetailPage />} />
            <Route path="organizing" element={<OrganizerPage />} />
            <Route path="teams" element={<MyTeamsPage />} />
            <Route path="teams/:teamId" element={<TeamPage />} />
            <Route path="player" element={<PlayerProfilePage />} />
            <Route path="friends" element={<FriendsPage />} />
            <Route path="matches/:matchId/control" element={<MatchControlPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="admin/users" element={<AdminUsersPage />} />
            <Route path="*" element={<PageStatus title="Page not found" message="This page is unavailable." />} />
          </Route>
        </Route>
      </Route>
      <Route element={<SiteLayout viewer={viewerFor(auth)} destinations={destinations} onLogout={onLogout} />}>
        <Route index element={<HomePage />} />
        {/* open to everyone, with or without an account */}
        <Route path="/tournaments" element={<PublicTournamentsPage />} />
        <Route path="/tournaments/:tournamentId" element={<PublicTournamentPage />} />
        <Route path="/matches" element={<MatchesPage />} />
        <Route path="/matches/:matchId" element={<MatchPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route element={<RequireAccess auth={auth} signInPath={destinations.login} adminOnly />}>
          {/* older links: the admin tools live in the dashboard */}
          <Route path="/admin" element={<Navigate to={destinations.adminDashboard} replace />} />
        </Route>
        <Route path="*" element={<PageStatus title="Page not found" message="This page is unavailable." />} />
      </Route>
    </Routes>
  );
}
