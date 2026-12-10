import { useOutletContext } from 'react-router';
import { AudienceSection } from '../components/AudienceSection';
import { CallToAction } from '../components/CallToAction';
import { FeaturedTournaments } from '../components/FeaturedTournaments';
import { FeaturesSection } from '../components/FeaturesSection';
import { HeroSection } from '../components/HeroSection';
import type { SiteOutlet } from '../components/SiteLayout';
import { featuredTournaments } from '../data/featuredTournaments';
import type { FeaturedTournament } from '../data/featuredTournaments';

export function HomePage({ tournaments = featuredTournaments }: { tournaments?: readonly FeaturedTournament[] }) {
  const { organize, destinations, onUnavailable } = useOutletContext<SiteOutlet>();

  return (
    <>
      <HeroSection organize={organize} onUnavailable={onUnavailable} />
      <FeaturesSection />
      <FeaturedTournaments tournaments={tournaments} destinations={destinations} onUnavailable={onUnavailable} />
      <AudienceSection organize={organize} onUnavailable={onUnavailable} />
      <CallToAction organize={organize} onUnavailable={onUnavailable} />
    </>
  );
}
