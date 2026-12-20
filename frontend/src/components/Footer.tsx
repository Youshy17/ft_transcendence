import { Link } from 'react-router';
import type { ActionTarget, HomeDestinations, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';
import { PitchLogo } from './PitchLogo';

type FooterProps = {
  organize: ActionTarget;
  destinations: HomeDestinations;
  onUnavailable: ShowNotice;
  onHome: boolean;
};

export function Footer({ organize, destinations, onUnavailable, onHome }: FooterProps) {
  const homePrefix = onHome ? '' : '/';
  const platform = [
    { label: 'About us', href: destinations.about },
    { label: 'Contact', href: destinations.contact },
    { label: 'Privacy policy', href: destinations.privacy },
  ];

  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-grid">
          <div className="footer-brand">
            <PitchLogo href={`${homePrefix}#top`} showPitch={false} />
            <p>Bringing football communities together, one competition at a time.</p>
          </div>
          <nav className="footer-links" aria-label="Discover">
            <h2>Discover</h2>
            <a href={`${homePrefix}#tournaments`}>Tournaments</a>
            <Link to="/matches">Matches</Link>
            <a href={`${homePrefix}#features`}>Platform features</a>
            <HomeAction action={organize} onUnavailable={onUnavailable}>Organize an event</HomeAction>
          </nav>
          <div className="footer-links">
            <h2>Platform</h2>
            {platform.map(({ label, href }) => href
              ? <a href={href} key={label}>{label}</a>
              : <span className="footer-unavailable" title="Page not available yet" key={label}>{label}<span className="visually-hidden"> (unavailable)</span></span>,
            )}
          </div>
        </div>
        <div className="footer-note">
          <span>PITCH. — ft_transcendence</span><span>Made for the love of football.</span>
        </div>
      </div>
    </footer>
  );
}
