import { useDeferredValue, useState } from 'react';
import { Search } from 'lucide-react';
import { useOutletContext, useSearchParams } from 'react-router';
import type { TournamentFormat, TournamentGender } from '../../api/competitionTypes';
import { usePublicTournaments } from '../../api/tournamentQueries';
import type { SiteOutlet } from '../../components/SiteLayout';
import { TournamentCard } from '../../components/TournamentCard';
import { toFeaturedTournaments } from '../../data/featuredTournaments';
import type { FeaturedTournament } from '../../data/featuredTournaments';
import { target } from '../../homeNavigation';
import '../../components/matches/matches.css';
import '../../components/tournaments/tournaments.css';

const PER_PAGE = 12;
const statuses: readonly { id: string; label: string; status?: FeaturedTournament['status'] }[] = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming', status: 'Upcoming' },
  { id: 'playing', label: 'In progress', status: 'In progress' },
  { id: 'finished', label: 'Finished', status: 'Completed' },
];
const formats: readonly { id: string; label: string; format?: TournamentFormat }[] = [
  { id: 'all', label: 'All formats' },
  { id: 'knockout', label: 'Knockout', format: 'single_elimination' },
  { id: 'league', label: 'League', format: 'round_robin' },
];
const genders: readonly { id: string; label: string; gender?: TournamentGender }[] = [
  { id: 'all', label: 'Everybody' },
  { id: 'men', label: "Men's", gender: 'men' },
  { id: 'women', label: "Women's", gender: 'women' },
  { id: 'mixed', label: 'Mixed', gender: 'mixed' },
];

export default function TournamentsPage() {
  const { destinations, onUnavailable } = useOutletContext<SiteOutlet>();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(() => params.get('q') ?? '');
  const deferredSearch = useDeferredValue(search.trim());
  const status = statuses.find(({ id }) => id === params.get('status')) ?? statuses[0];
  const format = formats.find(({ id }) => id === params.get('format')) ?? formats[0];
  const gender = genders.find(({ id }) => id === params.get('gender')) ?? genders[0];
  const tournaments = usePublicTournaments({ search: deferredSearch || undefined, format: format.format, gender: gender.gender });

  const found = toFeaturedTournaments(tournaments.data ?? []).filter((item) => !status.status || item.status === status.status);
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page'))) || 1));
  const shown = found.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const filtered = Boolean(deferredSearch || status.status || format.format || gender.gender);

  // The address keeps the choices. A new choice starts again at the first page.
  const choose = (changes: Record<string, string>) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    next.delete('page');
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    return next;
  }, { replace: true, preventScrollReset: true });
  const turnTo = (value: number) => {
    choose({ page: value > 1 ? String(value) : '' });
    document.getElementById('tournament-results')?.scrollIntoView();
  };

  return (
    <div className="matches-page">
      <section className="match-band" aria-labelledby="tournaments-title">
        <div className="wrap match-band-inner">
          <div className="match-band-heading">
            <h1 id="tournaments-title">Tournaments</h1>
            <p>Follow a competition, or find one for your team.</p>
          </div>
          <form role="search" onSubmit={(event) => event.preventDefault()}>
            <label className="tour-search">
              <Search size={18} aria-hidden="true" />
              <span className="visually-hidden">Search by name</span>
              <input type="search" value={search} maxLength={100} placeholder="Search by name"
                onChange={(event) => { setSearch(event.target.value); choose({ q: event.target.value.trim() }); }} />
            </label>
          </form>
        </div>
      </section>

      <div className="wrap match-list" id="tournament-results">
        <div className="match-controls">
          <div className="match-filters" role="group" aria-label="Status">
            {statuses.map(({ id, label }) => <button type="button" key={id} aria-pressed={id === status.id} onClick={() => choose({ status: id === 'all' ? '' : id })}>{label}</button>)}
          </div>
          <div className="match-filters" role="group" aria-label="Format">
            {formats.map(({ id, label }) => <button type="button" key={id} aria-pressed={id === format.id} onClick={() => choose({ format: id === 'all' ? '' : id })}>{label}</button>)}
          </div>
          <div className="match-filters" role="group" aria-label="Who can play">
            {genders.map(({ id, label }) => <button type="button" key={id} aria-pressed={id === gender.id} onClick={() => choose({ gender: id === 'all' ? '' : id })}>{label}</button>)}
          </div>
        </div>
        <p className="visually-hidden" aria-live="polite">
          {tournaments.isSuccess && `${found.length} ${found.length === 1 ? 'tournament' : 'tournaments'} found.`}
        </p>

        {shown.length > 0 ? (
          <ul className="tournament-grid" role="list" aria-label="Tournaments">
            {shown.map((tournament) => (
              <li key={tournament.id}>
                <TournamentCard tournament={tournament} onUnavailable={onUnavailable}
                  details={target(destinations.tournamentDetails?.(tournament.id), 'This page is not connected yet.')} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="match-group match-none" role="status">
            {tournaments.isPending ? <p>Loading the tournaments…</p> : tournaments.isError ? (
              <>
                <strong>The tournaments could not be loaded</strong>
                <p><button type="button" className="button match-outline" onClick={() => void tournaments.refetch()}>Try again</button></p>
              </>
            ) : filtered ? <><strong>No tournaments found</strong><p>Try another name, or show all of them.</p></>
              : <><strong>No tournaments yet</strong><p>They appear here as soon as an organizer opens one.</p></>}
          </div>
        )}

        {pages > 1 && (
          <nav className="tour-pages" aria-label="Pages">
            <button type="button" className="button match-outline" disabled={page === 1} onClick={() => turnTo(page - 1)}>Previous</button>
            <span>Page {page} of {pages}</span>
            <button type="button" className="button match-outline" disabled={page === pages} onClick={() => turnTo(page + 1)}>Next</button>
          </nav>
        )}
      </div>
    </div>
  );
}
