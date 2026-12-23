import { useState } from 'react';
import defaultCover from '../assets/v9/atlas.webp';
import type { FeaturedTournament } from '../data/featuredTournaments';
import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

type TournamentCardProps = {
  tournament: FeaturedTournament;
  details: ActionTarget;
  onUnavailable: ShowNotice;
};

export function TournamentCard({ tournament, details, onUnavailable }: TournamentCardProps) {
  const [failedCovers, setFailedCovers] = useState<string[]>([]);
  const image = [tournament.cover, defaultCover].find((src) => src && !failedCovers.includes(src));
  const statusLabel = tournament.status === 'Completed' ? 'Finished' : tournament.status;

  return (
    <article className="tournament-card" aria-labelledby={`title-${tournament.id}`}>
      <div className="tournament-cover">
        {image && <img src={image} alt="" loading="lazy" decoding="async" onError={() => setFailedCovers((failed) => [...failed, image])} />}
        <span className="tournament-status" data-status={tournament.status}>
          <span aria-hidden="true" />{statusLabel}
        </span>
      </div>
      <div className="tournament-copy">
        <p>{tournament.format}{tournament.gender && ` · ${tournament.gender}`}</p>
        <h3 id={`title-${tournament.id}`}>{tournament.name}</h3>
        <p className="tournament-note">{tournament.note}</p>
      </div>
      <HomeAction action={details} onUnavailable={onUnavailable} className="tournament-details" label={`View details for ${tournament.name}`}>
        View details <span className="button-arrow" aria-hidden="true">→</span>
      </HomeAction>
    </article>
  );
}
