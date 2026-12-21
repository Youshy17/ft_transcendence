import { Suspense, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { displayNameFor, useMyProfile } from '../../api/accountQueries';
import { useIsOrganizer, useMyRequests, useOrganizedTournaments } from '../../api/competitionQueries';
import { useCanOrganize, useIsAdmin } from '../../api/queryHelpers';
import { avatarSrc, useIncomingFriendRequests } from '../../api/userQueries';
import { PageStatus } from '../../components/PageStatus';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { LoadingText } from '../../components/dashboard/WorkspaceUi';
import { useSession } from '../../session/sessionContext';

// Shell for every /account page. RequireProfile guarantees a ready profile.
export default function WorkspaceLayout() {
  const profile = useMyProfile();
  const requests = useMyRequests();
  const isOrganizer = useIsOrganizer();
  const canOrganize = useCanOrganize();
  const isAdmin = useIsAdmin();
  const friendRequests = useIncomingFriendRequests().data?.total ?? 0;
  const organized = useOrganizedTournaments();
  const { logout } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('workspace-content')?.focus({ preventScroll: true });
  }, [pathname]);

  if (profile.data?.status !== 'ready') return <PageStatus title="Loading" message="Loading your dashboard…" loading />;

  const pendingInvites = requests.data?.filter((r) => r.type === 'invite' && r.status === 'pending').length ?? 0;
  const reviewsWaiting = (organized.data?.items ?? [])
    .filter((t) => t.status === 'registration_open' || t.status === 'registration_closed')
    .reduce((sum, t) => sum + t.teams.pending, 0);
  const handleLogout = () => {
    navigate('/', { replace: true });
    void logout();
  };

  return (
    <WorkspaceShell
      displayName={displayNameFor(profile.data.profile)}
      avatarUrl={avatarSrc(profile.data.profile.avatarUrl)}
      isOrganizer={isOrganizer}
      canOrganize={canOrganize}
      isAdmin={isAdmin}
      friendRequests={friendRequests}
      reviewsWaiting={reviewsWaiting}
      pendingInvites={pendingInvites}
      onLogout={handleLogout}
    >
      <Suspense fallback={<LoadingText>Loading page…</LoadingText>}>
        <Outlet />
      </Suspense>
    </WorkspaceShell>
  );
}
