import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { joinTarget, organizeTarget } from '../homeNavigation';
import type { ActionTarget, HomeDestinations, ShowNotice, Viewer } from '../homeNavigation';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import { PageStatus } from './PageStatus';

export type SiteOutlet = { organize: ActionTarget; join: ActionTarget; destinations: HomeDestinations; onUnavailable: ShowNotice };

type SiteLayoutProps = { viewer: Viewer; destinations: HomeDestinations; onLogout?: () => void };

export function SiteLayout({ viewer, destinations, onLogout }: SiteLayoutProps) {
  const [notice, setNotice] = useState('');
  const onHome = useLocation().pathname === '/';
  const organize = organizeTarget(viewer, destinations);
  const join = joinTarget(viewer, destinations);
  const outlet: SiteOutlet = { organize, join, destinations, onUnavailable: setNotice };

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar viewer={viewer} destinations={destinations} onUnavailable={setNotice} onHome={onHome} onLogout={onLogout} />
      <main id="main-content" tabIndex={-1}>
        <Suspense fallback={<PageStatus title="Loading" message="Loading the page…" loading />}>
          <Outlet context={outlet} />
        </Suspense>
      </main>
      <Footer organize={organize} destinations={destinations} onUnavailable={setNotice} onHome={onHome} />
      <div className="home-notice" data-visible={Boolean(notice)}>
        <p role="status">{notice}</p>
        {notice && <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>}
      </div>
    </>
  );
}
