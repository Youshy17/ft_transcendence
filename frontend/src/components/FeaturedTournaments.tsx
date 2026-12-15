import { useState } from 'react';
import type { FeaturedTournament } from '../data/featuredTournaments';
import { target } from '../homeNavigation';
import type { HomeDestinations, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';
import { TournamentCard } from './TournamentCard';

type Filter = 'all' | FeaturedTournament['status'];

const filters: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All tournaments' },
  { value: 'Upcoming', label: 'Upcoming' },
  { value: 'In progress', label: 'In progress' },
  { value: 'Completed', label: 'Finished' },
];

type FeaturedTournamentsProps = {
  tournaments: readonly FeaturedTournament[];
  state: 'loading' | 'error' | 'ready';
  destinations: HomeDestinations;
  onUnavailable: ShowNotice;
};

export function FeaturedTournaments({ tournaments, state, destinations, onUnavailable }: FeaturedTournamentsProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const visibleTournaments = filter === 'all' ? tournaments : tournaments.filter(({ status }) => status === filter);

  return (
    <section className="section tournaments" id="tournaments" aria-labelledby="tournaments-title" tabIndex={-1}>
      <div className="wrap">
        <div className="section-heading tournaments-heading">
          <div>
            <h2 id="tournaments-title">Find your next challenge.</h2>
            <p>Discover football competitions and find the right tournament for your team.</p>
          </div>
          <HomeAction
            className="text-link"
            action={target(destinations.tournamentDirectory, 'The tournament directory is not connected yet. You can browse the latest tournaments here.')}
            onUnavailable={onUnavailable}
          >
            View all tournaments <span aria-hidden="true">↗</span>
          </HomeAction>
        </div>
        <div className="tournament-filters" role="group" aria-label="Filter tournaments by status">
          {filters.map(({ value, label }) => (
            <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
          ))}
        </div>
        <p className="visually-hidden" aria-live="polite">
          {state === 'ready' && `${visibleTournaments.length} ${visibleTournaments.length === 1 ? 'tournament' : 'tournaments'} available.`}
        </p>
        {state === 'loading' ? (
          <p className="tournament-empty" role="status">Loading tournaments…</p>
        ) : state === 'error' ? (
          <p className="tournament-empty">Tournaments could not be loaded right now. Please try again later.</p>
        ) : tournaments.length === 0 ? (
          <p className="tournament-empty">No tournaments have been published yet. Check back soon.</p>
        ) : visibleTournaments.length > 0 ? (
          <ul className="tournament-grid" role="list" aria-label="Tournaments">
            {visibleTournaments.map((tournament) => (
              <li key={tournament.id}>
                <TournamentCard
                  tournament={tournament}
                  details={target(destinations.tournamentDetails?.(tournament.id), `Details for ${tournament.name} are not connected yet.`)}
                  onUnavailable={onUnavailable}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="tournament-empty">No tournaments match this filter. Choose another status to keep browsing.</p>
        )}
      </div>
    </section>
  );
}
