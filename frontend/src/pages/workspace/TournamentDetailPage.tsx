import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarClock, CalendarDays, ChartNoAxesColumn, ListOrdered, PenLine, Search, Settings2, Shield, ShieldCheck, Trophy, UserPlus, Users } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { useMyTeams } from '../../api/accountQueries';
import {
  useAddModerator, useBracket, useCreateTeam, useFixtureResult, useJoinRequest, useModerators, useMyRequests, useRejectTeam,
  useRemoveModerator, useScheduleFixture, useStandings, useTeamAction, useTournament, useTournamentAction, useTournamentTeams,
  useUpdateTournament,
} from '../../api/competitionQueries';
import type { TournamentAction } from '../../api/competitionQueries';
import type { Fixture, TeamSummary, Tournament, TournamentStatus } from '../../api/competitionTypes';
import { apiErrorText, apiStatus } from '../../api/errors';
import { useAccountId, useCanManage } from '../../api/queryHelpers';
import { useTournamentStats } from '../../api/statsQueries';
import type { LeaderboardRow } from '../../api/statsTypes';
import { publicName, usePlayerProfile, usePublicUsers, useUserSearch } from '../../api/userQueries';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import {
  confirmAction, fixtureStatusLabels, formatDate, formatDateTime, formatLabels, matchLength, teamStatusLabels, teamTone, toDateTimeInput,
  genderProblem, tournamentGenderLabels, tournamentStatusLabels, tournamentTone, whoCanPlay,
} from '../../components/dashboard/dashboardModel';
import { Badge, Button, ButtonLink, DetailList, EmptyState, ErrorText, LoadingText, Notice, PageHeader, PageSkeleton, Panel } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';
import { GenderField } from './GenderField';
import { teamSchema, tournamentEditSchema, type TournamentEditOutput, type TournamentEditValues } from './workspaceSchemas';

type ManageStep = { action: TournamentAction; label: string; variant: 'primary' | 'secondary' | 'danger'; confirm?: string };

const manageSteps: Record<TournamentStatus, ManageStep[]> = {
  draft: [
    { action: 'open', label: 'Open registration', variant: 'primary' },
    { action: 'delete', label: 'Delete draft', variant: 'danger', confirm: 'Delete this draft tournament?' },
  ],
  registration_open: [
    { action: 'close-registration', label: 'Close registration', variant: 'primary' },
    { action: 'cancel', label: 'Cancel tournament', variant: 'danger', confirm: 'Cancel this tournament? This cannot be undone.' },
  ],
  registration_closed: [
    { action: 'start', label: 'Start tournament', variant: 'primary', confirm: 'Start the tournament and generate the fixtures? Teams can no longer change.' },
    { action: 'open', label: 'Reopen registration', variant: 'secondary' },
    { action: 'cancel', label: 'Cancel tournament', variant: 'danger', confirm: 'Cancel this tournament? This cannot be undone.' },
  ],
  in_progress: [
    { action: 'cancel', label: 'Cancel tournament', variant: 'danger', confirm: 'Cancel this tournament while it is being played? This cannot be undone.' },
  ],
  completed: [],
  cancelled: [],
};

const EDITABLE: TournamentStatus[] = ['draft', 'registration_open', 'registration_closed'];

function EditTournamentForm({ tournament, onDone }: { tournament: Tournament; onDone: () => void }) {
  const update = useUpdateTournament(tournament.id);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<TournamentEditValues, unknown, TournamentEditOutput>({
    resolver: zodResolver(tournamentEditSchema),
    defaultValues: {
      name: tournament.name,
      description: tournament.description ?? '',
      gender: tournament.gender,
      registrationDeadline: toDateTimeInput(tournament.registrationDeadline),
      startDate: tournament.startDate.slice(0, 10),
      endDate: tournament.endDate?.slice(0, 10) ?? '',
      halfDurationMinutes: String(tournament.halfDurationMinutes ?? 45),
    },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await update.mutateAsync({
        name: values.name,
        description: values.description || null,
        // locked once registration opens
        ...(tournament.status === 'draft' ? { gender: values.gender } : {}),
        registrationDeadline: new Date(values.registrationDeadline).toISOString(),
        startDate: values.startDate,
        endDate: values.endDate || null,
        halfDurationMinutes: Number(values.halfDurationMinutes),
      });
      onDone();
    } catch (error) {
      setError('root', { message: apiErrorText(error, 'The tournament could not be saved.') });
    }
  });

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      <AccountInput {...register('name')} id="edit-tournament-name" label="Tournament name" required error={errors.name?.message} />
      <AccountField id="edit-tournament-description" label="Description" optional error={errors.description?.message}>
        {(attributes) => <textarea {...register('description')} {...attributes} rows={3} />}
      </AccountField>
      {tournament.status === 'draft' && <GenderField register={register('gender')} id="edit-tournament-gender" error={errors.gender?.message} />}
      <AccountInput {...register('registrationDeadline')} id="edit-tournament-deadline" label="Registration closes" type="datetime-local" required
        error={errors.registrationDeadline?.message} />
      <div className="account-pair">
        <AccountInput {...register('startDate')} id="edit-tournament-start" label="Start date" type="date" required error={errors.startDate?.message} />
        <AccountInput {...register('endDate')} id="edit-tournament-end" label="End date" type="date" optional error={errors.endDate?.message} />
      </div>
      <AccountInput {...register('halfDurationMinutes')} id="edit-tournament-half" label="Minutes per half" required inputMode="numeric"
        hint="Each match has two halves. Locked once the tournament starts." error={errors.halfDurationMinutes?.message} />
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={isSubmitting}>Save changes</Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

function OrganizerControls({ tournament }: { tournament: Tournament }) {
  const navigate = useNavigate();
  const action = useTournamentAction(tournament.id, () => navigate('/account/organizing', { replace: true }));
  const [editing, setEditing] = useState(false);
  const steps = manageSteps[tournament.status];
  const canEdit = EDITABLE.includes(tournament.status);

  const run = (step: ManageStep) => {
    if (step.confirm && !confirmAction(step.confirm)) return;
    action.mutate(step.action);
  };

  return (
    <Panel title="Organizer tools" icon={Settings2}
      actions={canEdit && !editing && <Button variant="ghost" onClick={() => setEditing(true)}><PenLine size={14} aria-hidden="true" />Edit details</Button>}>
      {editing && <EditTournamentForm tournament={tournament} onDone={() => setEditing(false)} />}
      {!editing && tournament.status === 'draft' && (
        <p className={ui.panelText}>Only you can see this draft. Open registration to let teams find it and register.</p>
      )}
      {!editing && tournament.status === 'in_progress' && (
        <p className={ui.panelText}>Enter each result in the fixtures below. Winners move on by themselves, and the tournament ends with the last result.</p>
      )}
      {!editing && (steps.length ? (
        <div className={ui.buttonRow}>
          {steps.map((step) => (
            <Button key={step.action} variant={step.variant} pending={action.isPending && action.variables === step.action}
              disabled={action.isPending} onClick={() => run(step)}>{step.label}</Button>
          ))}
        </div>
      ) : <p className={ui.panelText}>This tournament is {tournamentStatusLabels[tournament.status].toLowerCase()}: nothing left to manage.</p>)}
      {tournament.status === 'registration_closed' && tournament.teams.pending > 0 && (
        <p className={ui.panelText}>Approve or reject the {tournament.teams.pending} pending {tournament.teams.pending === 1 ? 'team' : 'teams'} before starting.</p>
      )}
      <ErrorText error={action.error} />
    </Panel>
  );
}

// Moderators set the match dates of one tournament. They cannot play in it.
function ModeratorsPanel({ tournament }: { tournament: Tournament }) {
  const moderators = useModerators(tournament.id);
  const add = useAddModerator(tournament.id);
  const remove = useRemoveModerator(tournament.id);
  const [term, setTerm] = useState('');
  const search = useUserSearch(term);
  const ids = moderators.data?.map((m) => m.userId) ?? [];
  const names = usePublicUsers(ids);
  const taken = new Set([...ids, tournament.createdById]);
  const results = search.data?.items.filter((user) => !taken.has(user.id)) ?? [];
  const finished = tournament.status === 'completed' || tournament.status === 'cancelled';

  return (
    <Panel title="Moderators" icon={ShieldCheck}>
      <p className={ui.panelText}>Moderators help you run the matches: they set the match dates. Someone who plays in this tournament cannot moderate it.</p>
      {moderators.isPending ? <LoadingText /> : moderators.isError ? <ErrorText error={moderators.error} /> : ids.length > 0 && (
        <ul className="workspace-list" role="list">
          {ids.map((id) => (
            <li key={id} className="workspace-list-row">
              <div className="workspace-list-copy"><strong>{publicName(names.get(id), 'Moderator')}</strong></div>
              <Button variant="ghost" pending={remove.isPending && remove.variables === id} disabled={remove.isPending}
                onClick={() => { if (confirmAction('Remove this moderator?')) remove.mutate(id); }}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {!finished && (
        <div className="workspace-invite">
          <label className="workspace-search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">Find a user to add as moderator</span>
            <input type="search" value={term} placeholder="Add a moderator: search by name or username" onChange={(event) => setTerm(event.target.value)} />
          </label>
          {term.trim().length >= 2 && (search.isPending ? <LoadingText rows={2}>Searching…</LoadingText> : search.isError ? <ErrorText error={search.error} /> : results.length === 0 ? (
            <p className={ui.panelText}>No users found.</p>
          ) : (
            <ul className="workspace-list" role="list">
              {results.map((user) => (
                <li key={user.id} className="workspace-list-row">
                  <div className="workspace-list-copy"><strong>{publicName(user)}</strong><span>@{user.username}</span></div>
                  <Button pending={add.isPending && add.variables === user.id} disabled={add.isPending}
                    onClick={() => add.mutate(user.id, { onSuccess: () => setTerm('') })}>Add</Button>
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}
      <ErrorText error={add.error ?? remove.error} />
    </Panel>
  );
}

function CreateTeamForm({ tournamentId }: { tournamentId: string }) {
  const createTeam = useCreateTeam(tournamentId);
  const navigate = useNavigate();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(teamSchema),
    defaultValues: { name: '', shortName: '', logoUrl: '' },
  });

  const submit = handleSubmit(async ({ name, shortName, logoUrl }) => {
    try {
      const team = await createTeam.mutateAsync({ name, ...(shortName ? { shortName } : {}), ...(logoUrl ? { logoUrl } : {}) });
      if (team) navigate(`/account/teams/${team.id}`);
    } catch (error) {
      if (apiStatus(error) === 409 && /name/i.test(apiErrorText(error))) setError('name', { message: apiErrorText(error) });
      else setError('root', { message: apiErrorText(error, 'The team could not be created. Please try again.') });
    }
  });

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      <AccountInput {...register('name')} id="team-name" label="Team name" required error={errors.name?.message} placeholder="Red Lions" />
      <div className="account-pair">
        <AccountInput {...register('shortName')} id="team-short" label="Short name" optional hint="2–5 letters or digits." error={errors.shortName?.message} placeholder="RL" autoCapitalize="characters" />
        <AccountInput {...register('logoUrl')} id="team-logo" label="Logo URL" optional type="url" error={errors.logoUrl?.message} placeholder="https://…" />
      </div>
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={isSubmitting}>Create team</Button>
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

function ParticipationPanel({ tournament }: { tournament: Tournament }) {
  const myTeams = useMyTeams();
  const player = usePlayerProfile();
  const myTeam = myTeams.data?.find((team) => team.tournamentId === tournament.id);

  let content;
  if (myTeams.isPending || player.isPending) content = <LoadingText />;
  else if (myTeam) {
    content = (
      <div className="workspace-list-row">
        <div className="workspace-list-copy">
          <strong>{myTeam.name}</strong>
          <span>{myTeam.myRole === 'leader' ? 'You lead this team' : 'You play for this team'} · {myTeam.memberCount}/{myTeam.maxPlayers} players</span>
        </div>
        <ButtonLink to={`/account/teams/${myTeam.id}`}>Open team</ButtonLink>
      </div>
    );
  } else if (tournament.status === 'draft') {
    content = <p className={ui.panelText}>Registration has not opened yet. Teams can register once it opens.</p>;
  } else if (!tournament.registrationOpen) {
    content = <p className={ui.panelText}>Registration is closed, so new teams cannot be created.</p>;
  } else if (player.data?.status !== 'ready') {
    content = (
      <EmptyState icon={UserPlus} compact>
        <p>Create your <Link to="/account/player">player profile</Link> first. Teams only accept players with a profile.</p>
      </EmptyState>
    );
  } else if (genderProblem(tournament.gender, player.data.player.gender)) {
    const only = tournament.gender === 'men' ? 'male' : 'female';
    content = (
      <EmptyState icon={UserPlus} compact>
        {player.data.player.gender === null
          ? <p>This is a {tournamentGenderLabels[tournament.gender].toLowerCase()} tournament. <Link to="/account/player">Choose your gender</Link> in your player profile to take part.</p>
          : <p>This is a {tournamentGenderLabels[tournament.gender].toLowerCase()} tournament: only {only} players can take part.</p>}
      </EmptyState>
    );
  } else {
    content = (
      <>
        <p className={ui.panelText}>Create a team and become its leader, or ask to join a team below.</p>
        <CreateTeamForm tournamentId={tournament.id} />
      </>
    );
  }

  return <Panel title="Your participation" icon={UserPlus}>{content}</Panel>;
}

function TeamRow({ team, canJoin, requested, canReview }: { team: TeamSummary; canJoin: boolean; requested: boolean; canReview: boolean }) {
  const join = useJoinRequest();
  const action = useTeamAction(team.id);
  const reject = useRejectTeam(team.id);

  const rejectTeam = () => {
    const reason = window.prompt(`Reject ${team.name}? You can give a reason (optional).`);
    if (reason !== null) reject.mutate(reason.trim());
  };

  return (
    <li className="workspace-list-row workspace-list-row--wrap">
      <div className="workspace-list-copy">
        <strong>{team.name}{team.shortName ? ` (${team.shortName})` : ''}</strong>
        <span>{team.memberCount}/{team.maxPlayers} players{team.acceptsPlayers ? ' · Looking for players' : ''}</span>
        {team.rejectionReason && <span>Reason: {team.rejectionReason}</span>}
      </div>
      <div className="workspace-row-actions">
        <Badge tone={teamTone[team.status]}>{teamStatusLabels[team.status]}</Badge>
        {canJoin && team.acceptsPlayers && (
          requested
            ? <span className="workspace-muted-label">Request sent</span>
            : <Button pending={join.isPending} onClick={() => join.mutate(team.id)}>Ask to join</Button>
        )}
        {canReview && team.status === 'pending' && (
          <>
            <Button variant="primary" pending={action.isPending} onClick={() => action.mutate('approve')}>Approve</Button>
            <Button variant="danger" pending={reject.isPending} onClick={rejectTeam}>Reject</Button>
          </>
        )}
        {canReview && team.status === 'approved' && (
          <Button variant="ghost" pending={reject.isPending} onClick={rejectTeam}>Reject</Button>
        )}
      </div>
      <ErrorText error={join.error ?? action.error ?? reject.error} />
    </li>
  );
}

function TeamsPanel({ tournament, canReview }: { tournament: Tournament; canReview: boolean }) {
  const teams = useTournamentTeams(tournament.id);
  const myTeams = useMyTeams();
  const myRequests = useMyRequests();
  const player = usePlayerProfile();

  const inTournament = myTeams.data?.some((team) => team.tournamentId === tournament.id) ?? true;
  const canJoin = tournament.registrationOpen && !inTournament && player.data?.status === 'ready'
    && !genderProblem(tournament.gender, player.data.player.gender);
  const requestedTeams = new Set(myRequests.data?.filter((r) => r.type === 'join' && r.status === 'pending').map((r) => r.teamId));

  let content;
  if (teams.isPending) content = <LoadingText>Loading teams…</LoadingText>;
  else if (teams.isError) content = <ErrorText error={teams.error} />;
  else if (teams.data.items.length === 0) content = <EmptyState icon={Users} compact><p>No teams have registered yet.</p></EmptyState>;
  else {
    content = (
      <ul className="workspace-list" role="list">
        {teams.data.items.map((team) => (
          <TeamRow key={team.id} team={team} canJoin={canJoin} requested={requestedTeams.has(team.id)} canReview={canReview} />
        ))}
      </ul>
    );
  }

  const pending = canReview && tournament.teams.pending > 0;
  return (
    <Panel title="Teams" count={teams.data?.total ?? 0} id="tournament-teams" icon={Users}
      actions={pending && <Badge tone="warning">{tournament.teams.pending} to review</Badge>}>
      {content}
    </Panel>
  );
}

function ResultForm({ fixture, knockout, onDone }: { fixture: Fixture; knockout: boolean; onDone: () => void }) {
  const save = useFixtureResult(fixture.id);
  const [home, setHome] = useState('');
  const [away, setAway] = useState('');
  const [winner, setWinner] = useState('');
  const [problem, setProblem] = useState('');
  const level = home !== '' && home === away;
  const score = (value: string) => /^\d{1,2}$/.test(value);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!score(home) || !score(away)) return setProblem('Enter both scores, from 0 to 99.');
    if (knockout && level && !winner) return setProblem('A knockout match needs a winner: choose who won on penalties.');
    setProblem('');
    save.mutate(
      { homeScore: Number(home), awayScore: Number(away), ...(knockout && level ? { winnerTeamId: winner } : {}) },
      { onSuccess: onDone },
    );
  };

  return (
    <form className="workspace-result-form" noValidate onSubmit={submit} aria-label={`Result of ${fixture.homeTeam?.name} against ${fixture.awayTeam?.name}`}>
      <div className="workspace-score-inputs">
        <label><span>{fixture.homeTeam?.name}</span>
          <input inputMode="numeric" maxLength={2} value={home} onChange={(event) => setHome(event.target.value.trim())} placeholder="0" />
        </label>
        <span aria-hidden="true">–</span>
        <label><span>{fixture.awayTeam?.name}</span>
          <input inputMode="numeric" maxLength={2} value={away} onChange={(event) => setAway(event.target.value.trim())} placeholder="0" />
        </label>
      </div>
      {knockout && level && (
        <div className="account-field">
          <label htmlFor={`winner-${fixture.id}`}>Won on penalties</label>
          <select id={`winner-${fixture.id}`} value={winner} onChange={(event) => setWinner(event.target.value)}>
            <option value="">Choose the winner</option>
            {fixture.homeTeamId && <option value={fixture.homeTeamId}>{fixture.homeTeam?.name}</option>}
            {fixture.awayTeamId && <option value={fixture.awayTeamId}>{fixture.awayTeam?.name}</option>}
          </select>
        </div>
      )}
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={save.isPending}>Save result</Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
      {problem && <p className={ui.error} role="alert">{problem}</p>}
      <ErrorText error={save.error} />
    </form>
  );
}

function ScheduleForm({ fixture, onDone }: { fixture: Fixture; onDone: () => void }) {
  const schedule = useScheduleFixture(fixture.id);
  const [when, setWhen] = useState(toDateTimeInput(fixture.scheduledAt));
  const [problem, setProblem] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const date = new Date(when);
    if (!when || Number.isNaN(date.getTime()) || date <= new Date()) return setProblem('Choose a date and time in the future.');
    setProblem('');
    schedule.mutate(date.toISOString(), { onSuccess: onDone });
  };

  return (
    <form className="workspace-result-form" noValidate onSubmit={submit}>
      <div className="account-field">
        <label htmlFor={`when-${fixture.id}`}>Match date and time</label>
        <input id={`when-${fixture.id}`} type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
      </div>
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={schedule.isPending}>Save date</Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
      {problem && <p className={ui.error} role="alert">{problem}</p>}
      <ErrorText error={schedule.error} />
    </form>
  );
}

function FixtureRow({ fixture, canModerate, knockout }: { fixture: Fixture; canModerate: boolean; knockout: boolean }) {
  const [mode, setMode] = useState<'view' | 'result' | 'date'>('view');
  const played = fixture.homeScore !== null && fixture.awayScore !== null;
  const canScore = canModerate && (fixture.status === 'scheduled' || fixture.status === 'live');
  // Not while the teams are unknown: match-service has no such match yet, and the date blocks its queue.
  const canDate = canModerate && fixture.status === 'scheduled';
  // match-service has the match, with the same id, once both teams are known
  const hasMatch = ['scheduled', 'live', 'finished'].includes(fixture.status);
  const awaitingResult = canScore && mode === 'view';

  return (
    <li className={`workspace-fixture${awaitingResult ? ' workspace-fixture--open' : ''}`}>
      <span className={fixture.winnerTeamId && fixture.winnerTeamId === fixture.homeTeamId ? 'workspace-fixture-winner' : undefined}>
        {fixture.homeTeam?.name ?? (fixture.status === 'bye' ? 'Bye' : 'To be decided')}
      </span>
      <strong className="workspace-fixture-score">{played ? `${fixture.homeScore} – ${fixture.awayScore}` : 'vs'}</strong>
      <span className={fixture.winnerTeamId && fixture.winnerTeamId === fixture.awayTeamId ? 'workspace-fixture-winner' : undefined}>
        {fixture.awayTeam?.name ?? (fixture.status === 'bye' ? 'Bye' : 'To be decided')}
      </span>
      <small>{fixtureStatusLabels[fixture.status]}{fixture.scheduledAt && fixture.status !== 'finished' ? ` · ${formatDateTime(fixture.scheduledAt)}` : ''}{fixture.decidedBy === 'penalties' ? ' · Penalties' : ''}</small>
      {mode === 'view' && (canScore || canDate || hasMatch) && (
        <div className="workspace-fixture-actions">
          {canScore && <ButtonLink variant="primary" to={`/account/matches/${fixture.id}/control`}>{fixture.status === 'live' ? 'Run live match' : 'Run match'}</ButtonLink>}
          {canScore && <Button variant="ghost" onClick={() => setMode('result')}>Enter result</Button>}
          {canDate && <Button variant="ghost" onClick={() => setMode('date')}><CalendarClock size={14} aria-hidden="true" />{fixture.scheduledAt ? 'Change date' : 'Set date'}</Button>}
          {hasMatch && <ButtonLink variant="ghost" to={`/matches/${fixture.id}`}>View match</ButtonLink>}
        </div>
      )}
      {mode === 'result' && <ResultForm fixture={fixture} knockout={knockout} onDone={() => setMode('view')} />}
      {mode === 'date' && <ScheduleForm fixture={fixture} onDone={() => setMode('view')} />}
    </li>
  );
}

function CompetitionPanel({ tournament, canModerate }: { tournament: Tournament; canModerate: boolean }) {
  const started = tournament.status === 'in_progress' || tournament.status === 'completed';
  const league = tournament.format === 'round_robin';
  const bracket = useBracket(tournament.id, started);
  const standings = useStandings(tournament.id, started && league);

  if (!started) {
    return (
      <Panel title={league ? 'Fixtures and table' : 'Bracket'} icon={Trophy}>
        <EmptyState icon={Trophy} compact><p>Fixtures are generated when the tournament starts.</p></EmptyState>
      </Panel>
    );
  }

  return (
    <>
      {league && (
        <Panel title="Table" icon={ListOrdered}>
          {standings.isPending ? <LoadingText /> : standings.isError ? <ErrorText error={standings.error} /> : (
            <div className="workspace-table-wrap">
              <table className="workspace-table">
                <thead>
                  <tr><th scope="col">#</th><th scope="col" data-align="start">Team</th><th scope="col">P</th><th scope="col">W</th><th scope="col">D</th><th scope="col">L</th><th scope="col">GD</th><th scope="col">Pts</th></tr>
                </thead>
                <tbody>
                  {standings.data.map((row) => (
                    <tr key={row.teamId}>
                      <td>{row.rank}</td><th scope="row">{row.teamName}</th><td>{row.played}</td><td>{row.won}</td>
                      <td>{row.drawn}</td><td>{row.lost}</td><td>{row.goalDiff}</td><td><strong>{row.points}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      <Panel title={league ? 'Fixtures' : 'Bracket'} icon={Trophy}>
        {bracket.isPending ? <LoadingText /> : bracket.isError ? <ErrorText error={bracket.error} /> : bracket.data.rounds.length === 0 ? (
          <EmptyState icon={CalendarDays} compact><p>No fixtures yet. They appear when the tournament starts.</p></EmptyState>
        ) : (
          <div className="workspace-rounds">
            {bracket.data.rounds.map((round) => (
              <section key={round.round} className="workspace-round" aria-label={round.name}>
                <h3>{round.name}</h3>
                <ul role="list">
                  {round.fixtures.map((fixture) => (
                    <FixtureRow key={fixture.id} fixture={fixture} knockout={!league}
                      canModerate={canModerate && tournament.status === 'in_progress'} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

function Leaders({ title, rows, value, names }: {
  title: string;
  rows: LeaderboardRow[];
  value: (row: LeaderboardRow) => string;
  names: Map<string, string | undefined>;
}) {
  return (
    <div>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className={ui.panelText}>Nobody yet.</p> : (
        <ol>
          {rows.map((row) => (
            <li key={row.userId}>
              <span><span>{row.rank}. {names.get(row.userId) ?? 'Player'}</span>{row.teamName && <small>{row.teamName}</small>}</span>
              <strong>{value(row)}</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// From stats-service, which counts the matches match-service reports.
function StatisticsPanel({ tournament }: { tournament: Tournament }) {
  const stats = useTournamentStats(tournament.id);
  const rows = stats.data ? [...stats.data.scorers, ...stats.data.assists, ...stats.data.discipline] : [];
  const users = usePublicUsers(rows.map((row) => row.userId));
  const names = new Map([...users].map(([id, user]) => [id, user ? publicName(user) : undefined]));

  return (
    <Panel title="Statistics" icon={ChartNoAxesColumn}>
      {stats.isPending ? <LoadingText /> : stats.isError ? <ErrorText error={stats.error} fallback="The statistics could not be loaded." /> : !stats.data ? (
        <EmptyState icon={ChartNoAxesColumn} compact><p>No statistics yet. They appear once the first match is played.</p></EmptyState>
      ) : (
        <>
          <DetailList items={[
            ['Matches played', String(stats.data.summary.matchesPlayed)],
            ['Goals', String(stats.data.summary.goals)],
            ['Goals per match', String(stats.data.summary.goalsPerMatch)],
          ]} />
          <div className="workspace-leaders">
            <Leaders title="Top scorers" rows={stats.data.scorers} names={names} value={(row) => String(row.goals)} />
            <Leaders title="Top assists" rows={stats.data.assists} names={names} value={(row) => String(row.assists)} />
            <Leaders title="Discipline" rows={stats.data.discipline} names={names}
              value={(row) => `${row.redCards ? `${row.redCards}R ` : ''}${row.yellowCards}Y`} />
          </div>
        </>
      )}
    </Panel>
  );
}

const STARTED: TournamentStatus[] = ['in_progress', 'completed'];

export default function TournamentDetailPage() {
  const { tournamentId } = useParams();
  const tournament = useTournament(tournamentId);
  const teams = useTournamentTeams(tournamentId);
  const accountId = useAccountId();
  const canManage = useCanManage(tournament.data);
  const creatorId = tournament.data?.createdById;
  const mine = !!creatorId && creatorId === accountId;
  const creators = usePublicUsers(creatorId && !mine ? [creatorId] : []);
  const back = canManage ? { to: '/account/organizing', label: 'Organizing' } : { to: '/account/tournaments', label: 'All tournaments' };

  if (tournament.isPending) return <><PageHeader title="Tournament" back={back} /><PageSkeleton label="Loading the tournament…" header={false} /></>;
  if (tournament.isError) {
    return (
      <>
        <PageHeader title="Tournament" back={back} />
        <ErrorText error={tournament.error} fallback="This tournament could not be loaded." />
      </>
    );
  }

  const t = tournament.data;
  const winner = t.winnerTeamId ? teams.data?.items.find((team) => team.id === t.winnerTeamId)?.name : undefined;
  const details: [string, string][] = [
    ['Format', formatLabels[t.format]],
    ['Who can play', whoCanPlay[t.gender]],
    ['Registration deadline', formatDate(t.registrationDeadline)],
    ['Starts', formatDate(t.startDate)],
    ['Ends', formatDate(t.endDate)],
    ['Teams', `${t.minTeams}–${t.maxTeams} (${t.teams.approved} approved, ${t.teams.pending} pending)`],
    ['Players per team', `${t.minPlayersPerTeam}–${t.maxPlayersPerTeam}`],
    ...(t.halfDurationMinutes ? [['Match length', matchLength(t.halfDurationMinutes)] as [string, string]] : []),
    ['Organizer', mine ? 'You' : publicName(creators.get(t.createdById), 'PITCH')],
  ];
  if (t.status === 'completed') details.unshift(['Champion', winner ?? '—']);
  if (t.format === 'round_robin') {
    details.push(['Legs', t.legs === 2 ? 'Home and away' : 'Single'], ['Points', `Win ${t.pointsWin} · Draw ${t.pointsDraw} · Loss ${t.pointsLoss}`]);
  }

  return (
    <>
      <PageHeader
        back={back}
        eyebrow={`${formatLabels[t.format]} · ${tournamentGenderLabels[t.gender]}`}
        title={t.name}
        subtitle={(
          <>
            <Badge tone={tournamentTone[t.status]}>{tournamentStatusLabels[t.status]}</Badge>
            {mine && <> <Badge tone="positive">You organize this</Badge></>}
          </>
        )}
      />
      {t.status === 'completed' && winner && (
        <Notice tone="champion" icon={Trophy}><p><strong>{winner}</strong> won {t.name}.</p></Notice>
      )}
      <div className="workspace-content-grid">
        <div className="workspace-left-stack">
          <Panel title="About" icon={Shield}>
            {t.description && <p className="workspace-description">{t.description}</p>}
            <DetailList items={details} />
          </Panel>
          <CompetitionPanel tournament={t} canModerate={canManage} />
          {STARTED.includes(t.status) && <StatisticsPanel tournament={t} />}
        </div>
        <div className="workspace-right-stack">
          {canManage && <OrganizerControls tournament={t} />}
          <ParticipationPanel tournament={t} />
          <TeamsPanel tournament={t} canReview={canManage} />
          {canManage && <ModeratorsPanel tournament={t} />}
        </div>
      </div>
    </>
  );
}
