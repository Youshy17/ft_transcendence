import { lazy, Suspense } from 'react';
import { useOutletContext } from 'react-router';
import { usePublicTournaments } from '../api/tournamentQueries';
import { AudienceSection } from '../components/AudienceSection';
import { CallToAction } from '../components/CallToAction';
import { FeaturedTournaments } from '../components/FeaturedTournaments';
import { FeaturesSection } from '../components/FeaturesSection';
import { HeroSection } from '../components/HeroSection';
import type { SiteOutlet } from '../components/SiteLayout';
import { toFeaturedTournaments } from '../data/featuredTournaments';

const LatestMatches = lazy(() => import('../components/matches/LatestMatches'));
const FEATURED = 12;

export function HomePage() {
  const { organize, canOrganize, join, destinations, onUnavailable } = useOutletContext<SiteOutlet>();
  const tournaments = usePublicTournaments();
  const state = tournaments.isPending ? 'loading' : tournaments.isError ? 'error' : 'ready';

  return (
    <>
      <HeroSection join={join} onUnavailable={onUnavailable} />
      <FeaturesSection />
      <FeaturedTournaments
        tournaments={toFeaturedTournaments(tournaments.data ?? []).slice(0, FEATURED)}
        state={state}
        destinations={destinations}
        onUnavailable={onUnavailable}
      />
      {/* loaded after the rest: it brings the live connection */}
      <Suspense fallback={null}><LatestMatches /></Suspense>
      <AudienceSection organize={organize} onUnavailable={onUnavailable} />
      <CallToAction join={join} organize={organize} canOrganize={canOrganize} onUnavailable={onUnavailable} />
    </>
  );
}
