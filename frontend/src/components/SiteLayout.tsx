import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router';
import { joinTarget, organizeTarget } from '../homeNavigation';
import type { ActionTarget, HomeDestinations, ShowNotice, Viewer } from '../homeNavigation';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import { PageStatus } from './PageStatus';

export type SiteOutlet = {
  organize: ActionTarget; canOrganize: boolean; join: ActionTarget; destinations: HomeDestinations; onUnavailable: ShowNotice;
};

type SiteLayoutProps = { viewer: Viewer; destinations: HomeDestinations; onLogout?: () => void };

export function SiteLayout({ viewer, destinations, onLogout }: SiteLayoutProps) {
  const [notice, setNotice] = useState('');
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const onHome = pathname === '/';

  // A link opens the next page at its top, or at the section it names (/#features), also from outside the site.
  // Back and forward (POP) to a page without a section keep the position the browser restores.
  useEffect(() => {
    if (!hash) {
      if (navigationType !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    let frame = 0;
    let tries = 0;
    let stopped = false;
    const scrollToSection = () => {
      const section = document.getElementById(decodeURIComponent(hash.slice(1)));
      // once the fonts are in, the headings above it have their final height
      if (section) void document.fonts.ready.then(() => { if (!stopped) section.scrollIntoView(); });
      else if (tries++ < 60) frame = requestAnimationFrame(scrollToSection); // the page may still be loading
    };
    scrollToSection();
    return () => { stopped = true; cancelAnimationFrame(frame); };
  }, [pathname, hash, navigationType]);
  const organize = organizeTarget(viewer, destinations);
  const join = joinTarget(viewer, destinations);
  const canOrganize = (viewer.kind === 'registered' || viewer.kind === 'admin') && viewer.canOrganize;
  const outlet: SiteOutlet = { organize, canOrganize, join, destinations, onUnavailable: setNotice };

  return (
    <>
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
