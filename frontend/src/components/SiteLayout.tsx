import { useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { organizeTarget } from '../homeNavigation';
import type { ActionTarget, HomeDestinations, ShowNotice, Viewer } from '../homeNavigation';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export type SiteOutlet = { organize: ActionTarget; destinations: HomeDestinations; onUnavailable: ShowNotice };

export function SiteLayout({ viewer, destinations }: { viewer: Viewer; destinations: HomeDestinations }) {
  const [notice, setNotice] = useState('');
  const onHome = useLocation().pathname === '/';
  const organize = organizeTarget(viewer, destinations);
  const outlet: SiteOutlet = { organize, destinations, onUnavailable: setNotice };

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar viewer={viewer} destinations={destinations} onUnavailable={setNotice} onHome={onHome} />
      <main id="main-content" tabIndex={-1}>
        <Outlet context={outlet} />
      </main>
      <Footer organize={organize} destinations={destinations} onUnavailable={setNotice} onHome={onHome} />
      <div className="home-notice" data-visible={Boolean(notice)}>
        <p role="status">{notice}</p>
        {notice && <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>}
      </div>
    </>
  );
}
