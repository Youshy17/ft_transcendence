import { useDeferredValue, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useOutletContext, useSearchParams } from 'react-router';
import type { TournamentFormat, TournamentGender } from '../../api/competitionTypes';
import { usePublicTournaments } from '../../api/tournamentQueries';
import type { TournamentOrder } from '../../api/tournamentQueries';
import type { SiteOutlet } from '../../components/SiteLayout';
import { TournamentCard } from '../../components/TournamentCard';
import { FilterMenu } from '../../components/tournaments/FilterMenu';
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
  { id: 'all', label: 'All' },
  { id: 'knockout', label: 'Knockout', format: 'single_elimination' },
  { id: 'league', label: 'League', format: 'round_robin' },
];
const genders: readonly { id: string; label: string; gender?: TournamentGender }[] = [
  { id: 'all', label: 'All' },
  { id: 'men', label: "Men's", gender: 'men' },
  { id: 'women', label: "Women's", gender: 'women' },
  { id: 'mixed', label: 'Mixed', gender: 'mixed' },
];

const sorts: readonly ({ id: string; label: string } & TournamentOrder)[] = [
  { id: 'newest', label: 'Recently added', sort: 'createdAt', order: 'desc' },
  { id: 'earliest', label: 'Earliest start', sort: 'startDate', order: 'asc' },
  { id: 'latest', label: 'Latest start', sort: 'startDate', order: 'desc' },
  { id: 'name', label: 'Name A–Z', sort: 'name', order: 'asc' },
];

export default function TournamentsPage() {
  const { destinations, onUnavailable } = useOutletContext<SiteOutlet>();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(() => params.get('q') ?? '');
  const searchBox = useRef<HTMLInputElement>(null);
  const deferredSearch = useDeferredValue(search.trim());
  const status = statuses.find(({ id }) => id === params.get('status')) ?? statuses[0];
  const format = formats.find(({ id }) => id === params.get('format')) ?? formats[0];
  const gender = genders.find(({ id }) => id === params.get('gender')) ?? genders[0];
  const sorting = sorts.find(({ id }) => id === params.get('sort')) ?? sorts[0];
  const tournaments = usePublicTournaments({
    search: deferredSearch || undefined, format: format.format, gender: gender.gender, order: { sort: sorting.sort, order: sorting.order },
  });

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
  const clearAll = () => {
    setSearch('');
    choose({ q: '', status: '', format: '', gender: '' });
  };
  // each filter in use, as a chip that removes it
  const chips = [
    ...(deferredSearch ? [{ key: 'q', label: `“${deferredSearch}”`, clear: () => { setSearch(''); choose({ q: '' }); } }] : []),
    ...(status.status ? [{ key: 'status', label: status.label, clear: () => choose({ status: '' }) }] : []),
    ...(format.format ? [{ key: 'format', label: format.label, clear: () => choose({ format: '' }) }] : []),
    ...(gender.gender ? [{ key: 'gender', label: gender.label, clear: () => choose({ gender: '' }) }] : []),
  ];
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
          <form role="search" aria-label="Find tournaments" onSubmit={(event) => event.preventDefault()}
            className="flex flex-wrap items-center gap-2.5 rounded-[11px] bg-[#1f3527] p-2.5">
            <label className="flex min-h-[46px] flex-[1_1_280px] items-center gap-2.5 rounded-[8px] bg-white px-3.5 text-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-lime">
              <Search size={18} className="flex-none text-muted" aria-hidden="true" />
              <span className="sr-only">Search by name</span>
              <input ref={searchBox} type="search" value={search} maxLength={100} placeholder="Search by name"
                className="min-h-11 min-w-0 flex-1 border-0 bg-transparent text-[0.9375rem] text-inherit outline-0"
                onChange={(event) => { setSearch(event.target.value); choose({ q: event.target.value.trim() }); }} />
            </label>
            <FilterMenu name="Status" options={statuses} value={status.id} onChoose={(id) => choose({ status: id === 'all' ? '' : id })} />
            <FilterMenu name="Format" options={formats} value={format.id} onChoose={(id) => choose({ format: id === 'all' ? '' : id })} />
            <FilterMenu name="Who can play" options={genders} value={gender.id} onChoose={(id) => choose({ gender: id === 'all' ? '' : id })} />
            <FilterMenu name="Sort by" options={sorts} value={sorting.id} onChoose={(id) => choose({ sort: id === 'newest' ? '' : id })} />
          </form>
          <div className="-mt-2 flex min-h-[34px] flex-wrap items-center gap-2">
            <p className="mr-2 text-base text-[var(--footer-text)]" aria-live="polite">
              {tournaments.isSuccess && <><strong className="text-white">{found.length}</strong> {found.length === 1 ? 'tournament' : 'tournaments'}</>}
            </p>
            {chips.map(({ key, label, clear }) => (
              // the chip goes away, so focus moves to the search box
              <button key={key} type="button" onClick={() => { clear(); searchBox.current?.focus(); }}
                className="flex min-h-8 items-center gap-1.5 rounded-full border-0 bg-lime pr-2.5 pl-3 text-sm font-bold text-on-lime hover:bg-lime-hover">
                <span className="sr-only">Remove filter: </span>{label}<X size={14} strokeWidth={2.5} aria-hidden="true" />
              </button>
            ))}
            {chips.length > 0 && (
              <button type="button" onClick={() => { clearAll(); searchBox.current?.focus(); }}
                className="min-h-8 border-0 bg-transparent px-2 text-sm font-semibold text-lime underline underline-offset-3 hover:text-white">
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="wrap match-list" id="tournament-results">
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
            ) : filtered ? (
              <>
                <strong>No tournaments match these filters</strong>
                <p><button type="button" className="button match-outline" onClick={clearAll}>Clear filters</button></p>
              </>
            )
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
