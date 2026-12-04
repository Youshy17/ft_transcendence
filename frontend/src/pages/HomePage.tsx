import { useState } from 'react';
import { AudienceSection } from '../components/AudienceSection';
import { CallToAction } from '../components/CallToAction';
import { FeaturedTournaments } from '../components/FeaturedTournaments';
import { FeaturesSection } from '../components/FeaturesSection';
import { Footer } from '../components/Footer';
import { HeroSection } from '../components/HeroSection';
import { Navbar } from '../components/Navbar';
import { featuredTournaments } from '../data/featuredTournaments';
import type { FeaturedTournament } from '../data/featuredTournaments';
import { organizeTarget } from '../homeNavigation';
import type { HomeDestinations, Viewer } from '../homeNavigation';

type HomePageProps = {
  viewer?: Viewer;
  destinations?: HomeDestinations;
  tournaments?: readonly FeaturedTournament[];
};

export function HomePage({
  viewer = { kind: 'guest' },
  destinations = {},
  tournaments = featuredTournaments,
}: HomePageProps) {
  const [notice, setNotice] = useState('');
  const organize = organizeTarget(viewer, destinations);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar viewer={viewer} destinations={destinations} onUnavailable={setNotice} />
      <main id="main-content" tabIndex={-1}>
        <HeroSection organize={organize} onUnavailable={setNotice} />
        <FeaturesSection />
        <FeaturedTournaments tournaments={tournaments} destinations={destinations} onUnavailable={setNotice} />
        <AudienceSection organize={organize} onUnavailable={setNotice} />
        <CallToAction organize={organize} onUnavailable={setNotice} />
      </main>
      <Footer organize={organize} destinations={destinations} onUnavailable={setNotice} />
      <div className="home-notice" data-visible={Boolean(notice)}>
        <p role="status">{notice}</p>
        {notice && <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>}
      </div>
    </>
  );
}
