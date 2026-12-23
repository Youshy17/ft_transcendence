import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays, Compass, GitFork, ListOrdered, ShieldCheck, ShieldPlus, Users } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { useCreateTournament, useOpenTournament } from '../../api/competitionQueries';
import type { CreateTournament } from '../../api/competitionTypes';
import { apiErrorText } from '../../api/errors';
import { useCanOrganize } from '../../api/queryHelpers';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import { knockoutHint } from '../../components/dashboard/dashboardModel';
import { Button, ButtonLink, EmptyState, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';
import { GenderField } from './GenderField';
import { tournamentSchema, type TournamentFormOutput, type TournamentFormValues } from './workspaceSchemas';

export type CreatedTournamentState = { created: { id: string; name: string; opened: boolean; openError?: string } };

const back = { to: '/account/organizing', label: 'My tournaments' };

const formats = [
  {
    value: 'single_elimination',
    title: 'Knockout',
    icon: GitFork,
    copy: 'Lose once and you are out. Winners move up the bracket until the final.',
  },
  {
    value: 'round_robin',
    title: 'League',
    icon: ListOrdered,
    copy: 'Every team plays every other team. The table decides the champion.',
  },
] as const;

function CreateTournamentForm() {
  const createTournament = useCreateTournament();
  const openTournament = useOpenTournament();
  const navigate = useNavigate();
  const { register, handleSubmit, setError, control, formState: { errors, isSubmitting } } = useForm<TournamentFormValues, unknown, TournamentFormOutput>({
    resolver: zodResolver(tournamentSchema),
    defaultValues: {
      name: '', description: '', format: 'single_elimination', gender: '', registrationDeadline: '', startDate: '', endDate: '',
      minTeams: '', maxTeams: '', minPlayersPerTeam: '', maxPlayersPerTeam: '', legs: '1', halfDurationMinutes: '45',
      pointsWin: '', pointsDraw: '', pointsLoss: '', openNow: true,
    },
  });
  const format = useWatch({ control, name: 'format' });
  const maxTeams = useWatch({ control, name: 'maxTeams' });
  const league = format === 'round_robin';

  const submit = handleSubmit(async (values) => {
    const count = (value: string) => (value ? Number(value) : undefined);
    const body: CreateTournament = {
      name: values.name,
      format: values.format,
      gender: values.gender,
      startDate: values.startDate,
      registrationDeadline: new Date(values.registrationDeadline).toISOString(),
      ...(values.description ? { description: values.description } : {}),
      ...(values.endDate ? { endDate: values.endDate } : {}),
      minTeams: count(values.minTeams),
      maxTeams: count(values.maxTeams),
      minPlayersPerTeam: count(values.minPlayersPerTeam),
      maxPlayersPerTeam: count(values.maxPlayersPerTeam),
      halfDurationMinutes: Number(values.halfDurationMinutes),
      ...(league ? {
        legs: Number(values.legs),
        pointsWin: count(values.pointsWin),
        pointsDraw: count(values.pointsDraw),
        pointsLoss: count(values.pointsLoss),
      } : {}),
    };

    let tournament;
    try {
      tournament = await createTournament.mutateAsync(body);
    } catch (error) {
      setError('root', { message: apiErrorText(error, 'The tournament could not be created. Please try again.') });
      return;
    }
    if (!tournament) return;

    // The draft exists now; opening registration is a second step that can fail on its own.
    const created: CreatedTournamentState['created'] = { id: tournament.id, name: tournament.name, opened: false };
    if (values.openNow) {
      try {
        await openTournament.mutateAsync(tournament.id);
        created.opened = true;
      } catch (error) {
        created.openError = apiErrorText(error, 'Registration could not be opened.');
      }
    }
    navigate(back.to, { state: { created } satisfies CreatedTournamentState });
  });

  const teamHint = !league ? knockoutHint(Number(maxTeams || 16)) : undefined;

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      <h3 className="workspace-form-section"><ShieldPlus size={16} aria-hidden="true" />The basics</h3>
      <AccountInput {...register('name')} id="tournament-name" label="Tournament name" required error={errors.name?.message} placeholder="Spring Cup" />
      <AccountField id="tournament-description" label="Description" optional error={errors.description?.message}>
        {(attributes) => <textarea {...register('description')} {...attributes} rows={3} placeholder="Where and how you play…" />}
      </AccountField>
      <GenderField register={register('gender')} id="tournament-gender" error={errors.gender?.message} />

      <fieldset className="workspace-choice-group">
        <legend className="workspace-form-section"><GitFork size={16} aria-hidden="true" />Format</legend>
        <div className="workspace-choices">
          {formats.map(({ value, title, icon: Icon, copy }) => (
            <label key={value} className="workspace-choice">
              <input type="radio" value={value} {...register('format')} />
              <span className="workspace-choice-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="workspace-choice-copy"><strong>{title}</strong><span>{copy}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {league && (
        <>
          <AccountField id="tournament-legs" label="Matches between two teams" error={errors.legs?.message}>
            {(attributes) => (
              <select {...register('legs')} {...attributes}>
                <option value="1">Once (single round)</option>
                <option value="2">Twice (home and away)</option>
              </select>
            )}
          </AccountField>
          <div className="workspace-triple">
            <AccountInput {...register('pointsWin')} id="tournament-points-win" label="Points for a win" optional inputMode="numeric" placeholder="3" error={errors.pointsWin?.message} />
            <AccountInput {...register('pointsDraw')} id="tournament-points-draw" label="For a draw" optional inputMode="numeric" placeholder="1" error={errors.pointsDraw?.message} />
            <AccountInput {...register('pointsLoss')} id="tournament-points-loss" label="For a loss" optional inputMode="numeric" placeholder="0" error={errors.pointsLoss?.message} />
          </div>
        </>
      )}

      <h3 className="workspace-form-section"><CalendarDays size={16} aria-hidden="true" />Dates</h3>
      <AccountInput {...register('registrationDeadline')} id="tournament-deadline" label="Registration closes" type="datetime-local" required
        hint="Teams can register until then." error={errors.registrationDeadline?.message} />
      <div className="account-pair">
        <AccountInput {...register('startDate')} id="tournament-start" label="Start date" type="date" required error={errors.startDate?.message} />
        <AccountInput {...register('endDate')} id="tournament-end" label="End date" type="date" optional error={errors.endDate?.message} />
      </div>

      <h3 className="workspace-form-section"><Users size={16} aria-hidden="true" />Teams and players</h3>
      <div className="account-pair">
        <AccountInput {...register('minTeams')} id="tournament-min-teams" label="Minimum teams" optional inputMode="numeric" placeholder="2"
          hint="Needed to start. From 2 to 64." error={errors.minTeams?.message} />
        <AccountInput {...register('maxTeams')} id="tournament-max-teams" label="Maximum teams" optional inputMode="numeric" placeholder="16"
          hint={teamHint || 'From 2 to 64.'} error={errors.maxTeams?.message} />
      </div>
      <div className="account-pair">
        <AccountInput {...register('minPlayersPerTeam')} id="tournament-min-players" label="Minimum players per team" optional inputMode="numeric" placeholder="1" error={errors.minPlayersPerTeam?.message} />
        <AccountInput {...register('maxPlayersPerTeam')} id="tournament-max-players" label="Maximum players per team" optional inputMode="numeric" placeholder="11" error={errors.maxPlayersPerTeam?.message} />
      </div>
      <AccountInput {...register('halfDurationMinutes')} id="tournament-half" label="Minutes per half" required inputMode="numeric"
        hint="Each match has two halves. From 1 to 45." error={errors.halfDurationMinutes?.message} />

      <label className="workspace-check">
        <input type="checkbox" {...register('openNow')} />
        <span><strong>Open registration now</strong>Teams can find your tournament and register right away. Leave this off to keep it as a private draft.</span>
      </label>
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={isSubmitting}>Create tournament</Button>
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

// Players need the organizer role, which an administrator gives.
function OrganizeByAdmin() {
  return (
    <>
      <PageHeader eyebrow="Organize" title="Organize a tournament"
        subtitle="Tournaments on PITCH are created by organizers." />
      <Panel title="How to organize a tournament" icon={ShieldCheck} className="workspace-panel--narrow">
        <EmptyState icon={ShieldCheck}>
          <p>Contact a PITCH administrator and tell them about your idea. They can make you an organizer: you then create and run your own tournaments here.</p>
        </EmptyState>
        <p className={ui.panelText}>In the meantime, you can join a tournament with your team, or build a new team and invite your friends.</p>
        <div className={ui.buttonRow}>
          <ButtonLink to="/account/tournaments" variant="primary"><Compass size={16} aria-hidden="true" />Find a tournament</ButtonLink>
          <ButtonLink to="/account/teams">My teams</ButtonLink>
        </div>
      </Panel>
    </>
  );
}

export default function CreateTournamentPage() {
  const canOrganize = useCanOrganize();
  if (!canOrganize) return <OrganizeByAdmin />;

  return (
    <>
      <PageHeader back={back} eyebrow="Organize" title="Create a tournament"
        subtitle="Set it up your way. You run it from your dashboard: approve teams, start it and enter the results." />
      <Panel title="Tournament settings" icon={ShieldPlus} className="workspace-panel--narrow">
        <CreateTournamentForm />
      </Panel>
    </>
  );
}
