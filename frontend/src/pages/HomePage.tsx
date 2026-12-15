import { useOutletContext } from 'react-router';
import { useFeaturedTournaments } from '../api/tournamentQueries';
import { AudienceSection } from '../components/AudienceSection';
import { CallToAction } from '../components/CallToAction';
import { FeaturedTournaments } from '../components/FeaturedTournaments';
import { FeaturesSection } from '../components/FeaturesSection';
import { HeroSection } from '../components/HeroSection';
import type { SiteOutlet } from '../components/SiteLayout';

export function HomePage() {
  const { organize, join, destinations, onUnavailable } = useOutletContext<SiteOutlet>();
  const tournaments = useFeaturedTournaments();
  const state = tournaments.isPending ? 'loading' : tournaments.isError ? 'error' : 'ready';

  return (
    <>
      <HeroSection join={join} onUnavailable={onUnavailable} />
      <FeaturesSection />
      <FeaturedTournaments
        tournaments={tournaments.data ?? []}
        state={state}
        destinations={destinations}
        onUnavailable={onUnavailable}
      />
      <AudienceSection organize={organize} onUnavailable={onUnavailable} />
      <CallToAction join={join} organize={organize} onUnavailable={onUnavailable} />
    </>
  );
}
