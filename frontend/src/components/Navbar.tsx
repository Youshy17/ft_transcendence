import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { LogOut } from 'lucide-react';
import { target } from '../homeNavigation';
import type { HomeDestinations, ShowNotice, Viewer } from '../homeNavigation';
import { AccountPicture } from './AccountPicture';
import { NotificationMenu } from './notifications/NotificationMenu';
import { HomeAction } from './HomeAction';
import { PitchLogo } from './PitchLogo';

type NavbarProps = {
  viewer: Viewer;
  destinations: HomeDestinations;
  onUnavailable: ShowNotice;
  onHome: boolean;
  onLogout?: () => void;
};

export function Navbar({ viewer, destinations, onUnavailable, onHome, onLogout }: NavbarProps) {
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
        {/* on the home page these scroll back to the top; elsewhere they open it without reloading the site */}
        <PitchLogo href={onHome ? '#top' : '/'} clientSide={!onHome} />
        <nav className="nav-links" id="main-navigation" aria-label="Main navigation" data-open={menuOpen}>
          {onHome
            ? <a href="#top" aria-current="page" ref={firstMenuLink} onClick={closeMenu}>Home</a>
            : <Link to="/" ref={firstMenuLink} onClick={closeMenu}>Home</Link>}
          <NavLink to="/tournaments" onClick={closeMenu}>Tournaments</NavLink>
          <NavLink to="/matches" onClick={closeMenu}>Matches</NavLink>
          {viewer.kind === 'registered' && (
            <HomeAction
              action={target(destinations.myTournaments, 'My teams is not connected yet.')}
              onUnavailable={onUnavailable}
              onActivate={handlePrivateNav}
            >
              My teams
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
          {/* on a phone, away from the account picture so it isn't pressed by mistake */}
          {viewer.kind !== 'guest' && viewer.kind !== 'loading' && onLogout && (
            <button type="button" className="nav-menu-logout" onClick={() => { handlePrivateNav(); onLogout(); }}>
              <LogOut size={17} aria-hidden="true" />Log out
            </button>
          )}
        </nav>
        <div className="nav-account">
          {viewer.kind === 'loading' ? <span className="nav-login" role="status">Loading…</span> : viewer.kind === 'guest' ? (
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
            <>
              <NotificationMenu variant="site" onOpen={closeMenu} />
              <HomeAction
                action={target(destinations.account, 'The account page is not connected yet.')}
                className="nav-profile"
                label="My account"
                onUnavailable={onUnavailable}
                onActivate={closeMenu}
              >
                <span className="nav-avatar" aria-hidden="true"><AccountPicture url={viewer.avatarUrl} letters={viewer.displayName.charAt(0).toUpperCase()} /></span>
                <span className="nav-profile-label">My account</span>
              </HomeAction>
              {onLogout && (
                <button type="button" className="nav-login nav-logout" onClick={() => { closeMenu(); onLogout(); }}>
                  <LogOut size={16} aria-hidden="true" />Log out
                </button>
              )}
            </>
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
