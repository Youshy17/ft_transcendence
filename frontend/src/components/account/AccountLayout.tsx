import { Suspense, useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import type { AuthState } from '../../auth';
import { PageStatus } from '../PageStatus';
import { PitchLogo } from '../PitchLogo';
import { signInReturnPath } from '../returnPath';
import './account.css';

export function AccountLayout() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="account-layout">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="account-header">
        <PitchLogo href="/" clientSide />
        <Link className="account-back" to="/"><ArrowLeft size={16} aria-hidden="true" /> Back to home</Link>
      </header>
      <main id="main-content" ref={main} tabIndex={-1} className="account-main">
        <Suspense fallback={<PageStatus title="Loading" message="Loading your account page…" loading />}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="account-footer">
        <span>PITCH. — ft_transcendence</span>
        <span>Made for the love of football.</span>
      </footer>
    </div>
  );
}

export function GuestAccountRoutes({ auth, accountPath }: { auth: AuthState; accountPath: string }) {
  const location = useLocation();
  if (auth.status === 'loading') {
    return <PageStatus title="Checking access" message="Checking your account status…" loading />;
  }
  if (auth.status === 'authenticated') {
    // Linking Google from Settings failed: auth-service always sends errors to the log-in page.
    const googleError = location.pathname === '/login' && new URLSearchParams(location.search).get('error');
    if (googleError) return <Navigate to={`/account/settings?${new URLSearchParams({ googleError })}`} replace />;
    return <Navigate to={signInReturnPath(location) ?? accountPath} replace />;
  }
  return <Outlet />;
}
