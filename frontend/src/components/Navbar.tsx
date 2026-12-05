import { useEffect, useRef, useState } from 'react';
import { target } from '../homeNavigation';
import type { HomeDestinations, ShowNotice, Viewer } from '../homeNavigation';
import { HomeAction } from './HomeAction';
import { PitchLogo } from './PitchLogo';

type NavbarProps = {
  viewer: Viewer;
  destinations: HomeDestinations;
  onUnavailable: ShowNotice;
};

export function Navbar({ viewer, destinations, onUnavailable }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const firstMenuLink = useRef<HTMLAnchorElement>(null);
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (menuOpen) firstMenuLink.current?.focus();
  }, [menuOpen]);

  function handlePrivateNav() {
    if (menuOpen) menuToggle.current?.focus();
    closeMenu();
  }

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) handlePrivateNav();
      }}
    >
      <div className="wrap nav-inner">
        <PitchLogo />
        <nav className="nav-links" id="main-navigation" aria-label="Main navigation" data-open={menuOpen}>
          <a href="#top" aria-current="page" ref={firstMenuLink} onClick={closeMenu}>Home</a>
          <a href="#features" onClick={closeMenu}>Features</a>
          <a href="#tournaments" onClick={closeMenu}>Tournaments</a>
          {viewer.kind === 'registered' && (
            <HomeAction
              action={target(destinations.myTournaments, 'My tournaments is not connected yet.')}
              onUnavailable={onUnavailable}
              onActivate={handlePrivateNav}
            >
              My tournaments
            </HomeAction>
          )}
          {viewer.kind === 'admin' && (
            <HomeAction
              action={target(destinations.adminDashboard, 'The admin dashboard is not connected yet.')}
              onUnavailable={onUnavailable}
              onActivate={handlePrivateNav}
            >
              Admin dashboard
            </HomeAction>
          )}
        </nav>
        <div className="nav-account">
          {viewer.kind === 'guest' ? (
            <>
              <HomeAction
                action={target(destinations.login, 'The log-in page is not connected yet.')}
                className="nav-login"
                onUnavailable={onUnavailable}
                onActivate={closeMenu}
              >
                Log in
              </HomeAction>
              <HomeAction
                action={target(destinations.signUp, 'The sign-up page is not connected yet.')}
                className="button button--solid nav-signup"
                onUnavailable={onUnavailable}
                onActivate={closeMenu}
              >
                Sign up
              </HomeAction>
            </>
          ) : (
            <HomeAction
              action={target(destinations.account, 'The account page is not connected yet.')}
              className="nav-profile"
              label="My account"
              onUnavailable={onUnavailable}
              onActivate={closeMenu}
            >
              <span className="nav-avatar" aria-hidden="true">{viewer.displayName.charAt(0).toUpperCase()}</span>
              <span className="nav-profile-label">My account</span>
              <span aria-hidden="true">⌄</span>
            </HomeAction>
          )}
          <button
            type="button"
            className="menu-toggle"
            ref={menuToggle}
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            aria-controls="main-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span aria-hidden="true">☰</span>
          </button>
        </div>
      </div>
    </header>
  );
}
