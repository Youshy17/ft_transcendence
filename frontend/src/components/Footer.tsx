import { Mail } from 'lucide-react';
import { Link } from 'react-router';
import { ContactEmail } from './info/ContactEmail';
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
  const platform = [
    { label: 'About us', href: destinations.about },
    { label: 'Privacy policy', href: destinations.privacy },
    { label: 'Terms of service', href: destinations.terms },
  ];

  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-grid">
          <div className="footer-brand">
            <PitchLogo href={onHome ? '#top' : '/'} clientSide={!onHome} showPitch={false} />
            <p>Bringing football communities together, one competition at a time.</p>
          </div>
          <nav className="footer-links" aria-label="Discover">
            <h2>Discover</h2>
            <Link to="/tournaments">Tournaments</Link>
            <Link to="/matches">Matches</Link>
            {onHome ? <a href="#features">Platform features</a> : <Link to="/#features">Platform features</Link>}
            <HomeAction action={organize} onUnavailable={onUnavailable}>Organize an event</HomeAction>
          </nav>
          <div className="footer-links">
            <h2>Platform</h2>
            {platform.map(({ label, href }) => href
              ? <Link to={href} key={label}>{label}</Link>
              : <span className="footer-unavailable" title="Page not available yet" key={label}>{label}<span className="visually-hidden"> (unavailable)</span></span>,
            )}
          </div>
          <div className="footer-links footer-contact" id="contact">
            <h2>Contact us</h2>
            <p>Questions, ideas, a problem, or want to organize tournaments? Write to us.</p>
            <span className="footer-email"><Mail size={16} aria-hidden="true" /><ContactEmail /></span>
          </div>
        </div>
        <div className="footer-note">
          <span>PITCH. — ft_transcendence</span><span>Made for the love of football.</span>
        </div>
      </div>
    </footer>
  );
}
