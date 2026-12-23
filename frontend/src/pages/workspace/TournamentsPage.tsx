import { useDeferredValue, useState } from 'react';
import { CalendarDays, Plus, Search, Trophy, Users } from 'lucide-react';
import { Link } from 'react-router';
import { useTournaments } from '../../api/competitionQueries';
import type { TournamentFormat, TournamentGender, TournamentStatus } from '../../api/competitionTypes';
import { useCanOrganize } from '../../api/queryHelpers';
import { formatDate, formatLabels, tournamentGenderLabels, tournamentStatusLabels, tournamentTone } from '../../components/dashboard/dashboardModel';
import { Badge, Button, ButtonLink, EmptyState, ErrorText, LoadingText, PageHeader } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';

const statusOptions: readonly TournamentStatus[] = ['registration_open', 'registration_closed', 'in_progress', 'completed', 'cancelled'];

export default function TournamentsPage() {
  const canOrganize = useCanOrganize();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TournamentStatus | ''>('');
  const [format, setFormat] = useState<TournamentFormat | ''>('');
  const [gender, setGender] = useState<TournamentGender | ''>('');
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search.trim());
  const tournaments = useTournaments({
    search: deferredSearch || undefined, status: status || undefined, format: format || undefined, gender: gender || undefined, page,
  });

  const totalPages = tournaments.data ? Math.max(1, Math.ceil(tournaments.data.total / tournaments.data.limit)) : 1;
  const resetPage = () => setPage(1);

  return (
    <>
      <PageHeader
        eyebrow="Compete"
        title="Tournaments"
        subtitle="Find a competition, then create a team or ask to join one."
        actions={canOrganize && <ButtonLink variant="primary" to="/account/tournaments/new"><Plus size={16} aria-hidden="true" />Create tournament</ButtonLink>}
      />

      <form className={`${ui.card} workspace-filters`} role="search" onSubmit={(event) => event.preventDefault()}>
        <label className="workspace-search">
          <Search size={16} aria-hidden="true" />
          <span className="visually-hidden">Search tournaments</span>
          <input type="search" value={search} placeholder="Search by name" onChange={(event) => { setSearch(event.target.value); resetPage(); }} />
        </label>
        <label className="workspace-select">
          <span>Status</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as TournamentStatus | ''); resetPage(); }}>
            <option value="">All statuses</option>
            {canOrganize && <option value="draft">{tournamentStatusLabels.draft}</option>}
            {statusOptions.map((value) => <option key={value} value={value}>{tournamentStatusLabels[value]}</option>)}
          </select>
        </label>
        <label className="workspace-select">
          <span>Format</span>
          <select value={format} onChange={(event) => { setFormat(event.target.value as TournamentFormat | ''); resetPage(); }}>
            <option value="">All formats</option>
            <option value="single_elimination">{formatLabels.single_elimination}</option>
            <option value="round_robin">{formatLabels.round_robin}</option>
          </select>
        </label>
        <label className="workspace-select">
          <span>Who can play</span>
          <select value={gender} onChange={(event) => { setGender(event.target.value as TournamentGender | ''); resetPage(); }}>
            <option value="">Everybody</option>
            {(['men', 'women', 'mixed'] as const).map((value) => <option key={value} value={value}>{tournamentGenderLabels[value]}</option>)}
          </select>
        </label>
      </form>

      {tournaments.isPending ? (
        <LoadingText>Loading tournaments…</LoadingText>
      ) : tournaments.isError ? (
        <ErrorText error={tournaments.error} fallback="Tournaments could not be loaded. Please try again later." />
      ) : tournaments.data.items.length === 0 ? (
        <section className={`${ui.card} ${ui.panelPadding}`}>
          <EmptyState icon={Trophy}>
            <p>{search || status || format || gender ? 'No tournaments match these filters.' : 'No tournaments have been published yet.'}</p>
          </EmptyState>
        </section>
      ) : (
        <>
          <ul className="workspace-tournament-grid" role="list" aria-busy={tournaments.isFetching}>
            {tournaments.data.items.map((t) => (
              <li key={t.id}>
                <Link className={`${ui.card} workspace-tournament-card`} to={`/account/tournaments/${t.id}`}>
                  <div className="workspace-tournament-card-top">
                    <Badge tone={tournamentTone[t.status]}>{tournamentStatusLabels[t.status]}</Badge>
                    <span className="workspace-muted-label">{formatLabels[t.format]} · {tournamentGenderLabels[t.gender]}</span>
                  </div>
                  <h2>{t.name}</h2>
                  {t.description && <p className="workspace-clamp">{t.description}</p>}
                  <ul className="workspace-meta" role="list">
                    <li><CalendarDays size={14} aria-hidden="true" />Starts {formatDate(t.startDate)}</li>
                    <li><Users size={14} aria-hidden="true" />{t.teams.approved}/{t.maxTeams} teams approved</li>
                  </ul>
                  {t.registrationOpen && <span className="workspace-card-note">Registration open until {formatDate(t.registrationDeadline)}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <nav className="workspace-pagination" aria-label="Tournament pages">
              <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span>Page {page} of {totalPages}</span>
              <Button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
