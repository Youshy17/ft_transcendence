import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarClock, Compass, GitFork, ListOrdered, Mail, ShieldCheck } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import type { Control } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { COVER_MAX_BYTES, useCreateTournament, useOpenTournament, useTournamentCover } from '../../api/competitionQueries';
import type { CreateTournament } from '../../api/competitionTypes';
import { apiErrorText } from '../../api/errors';
import { useCanOrganize } from '../../api/queryHelpers';
import { CONTACT_EMAIL, contactMailto } from '../../contact';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import { formatLabels, matchLength, tournamentGenderLabels, whoCanPlay } from '../../components/dashboard/dashboardModel';
import { Button, ButtonLink, DetailList, EmptyState, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { buttonClass, ui } from '../../components/dashboard/uiClasses';
import { PicturePicker } from '../../components/dashboard/PicturePicker';
import { pictureErrorText, useChosenPicture } from '../../components/dashboard/pictures';
import {
  dateLimits, formatDay, formatMoment, leaguePoints, playerRange, stepWithError, suggestedDates, teamRange, teamSizeOf, teamSizes, teamsHint, wizardSteps,
} from './tournamentWizard';
import type { TeamSize } from './tournamentWizard';
import { ChoiceCard, ChoiceGroup, ReviewRow, Stepper } from './WizardParts';
import { tournamentSchema, type TournamentFormOutput, type TournamentFormValues } from './workspaceSchemas';

export type CreatedTournamentState = { created: { id: string; name: string; opened: boolean; openError?: string; coverError?: string } };

const back = { to: '/account/organizing', label: 'My tournaments' };

const formats = [
  { value: 'single_elimination', icon: GitFork, copy: 'Lose once and you are out. Winners move up the bracket until the final.' },
  { value: 'round_robin', icon: ListOrdered, copy: 'Every team plays every other team. The table decides the champion.' },
] as const;

const genders = [
  { value: 'mixed', copy: 'Mixed teams: any player can join.' },
  { value: 'men', copy: 'Only male players can join a team.' },
  { value: 'women', copy: 'Only female players can join a team.' },
] as const;

const emptyTournament: TournamentFormValues = {
  name: '', description: '', format: 'single_elimination', gender: '', registrationDeadline: '', startDate: '', endDate: '',
  minTeams: '', maxTeams: '', minPlayersPerTeam: '', maxPlayersPerTeam: '', legs: '1', halfDurationMinutes: '45',
  pointsWin: '', pointsDraw: '', pointsLoss: '', openNow: true,
};

type Field = keyof TournamentFormValues;

function useTournamentValues(control: Control<TournamentFormValues, unknown, TournamentFormOutput>): TournamentFormValues {
  return { ...emptyTournament, ...useWatch({ control }) };
}

const genderText = (gender: string) => (gender in whoCanPlay ? whoCanPlay[gender as keyof typeof whoCanPlay] : 'Not chosen yet');
const sizeText = (values: TournamentFormValues) =>
  teamSizeOf(values.halfDurationMinutes, values.minPlayersPerTeam, values.maxPlayersPerTeam)?.label ?? 'Your own numbers';
const halfText = (half: string) => (/^\d+$/.test(half.trim()) ? matchLength(Number(half)) : 'Not set');

// The card beside the form: what the tournament looks like so far.
function LiveSummary({ control }: { control: Control<TournamentFormValues, unknown, TournamentFormOutput> }) {
  const values = useTournamentValues(control);
  const gender = values.gender in tournamentGenderLabels ? tournamentGenderLabels[values.gender as keyof typeof tournamentGenderLabels] : null;
  const hint = teamsHint(values);
  return (
    <aside aria-labelledby="tournament-summary-title" className="sticky top-6 rounded-card border border-line bg-white p-5 shadow-card">
      <p className="text-2xs font-extrabold tracking-[0.08em] text-green uppercase">Live summary</p>
      <h2 id="tournament-summary-title" className="mt-1.5 text-[1.125rem] leading-[1.25] tracking-[-0.02em] wrap-anywhere">
        {values.name.trim() || 'Your tournament'}
      </h2>
      <p className="mt-1 text-sm text-muted">{formatLabels[values.format]}{gender && ` · ${gender}`}</p>
      <DetailList items={[
        ['Team size', sizeText(values)],
        ['Match length', halfText(values.halfDurationMinutes)],
        ['Players per team', playerRange(values)],
        ['Teams', teamRange(values)],
        ['Registration closes', formatMoment(values.registrationDeadline) || 'Not set'],
        ['Starts', formatDay(values.startDate) || 'Not set'],
      ]} />
      {hint && <p className="mt-3 rounded-panel bg-hover-soft px-3 py-2.5 text-xs leading-[1.5] text-muted">{hint}</p>}
    </aside>
  );
}

// Step 4: everything at a glance, with a way back to each step.
function Review({ control, cover, onEdit }: {
  control: Control<TournamentFormValues, unknown, TournamentFormOutput>; cover: boolean; onEdit: (step: number) => void;
}) {
  const values = useTournamentValues(control);
  const league = values.format === 'round_robin';
  const closes = formatMoment(values.registrationDeadline);
  const starts = formatDay(values.startDate);
  const ends = formatDay(values.endDate);
  return (
    <section aria-labelledby="tournament-review-title" className="rounded-[11px] border border-line bg-hover-soft px-4 pt-3 pb-1">
      <h3 id="tournament-review-title" className="text-sm">Check before you create</h3>
      <dl className="m-0 mt-1">
        <ReviewRow term="Name" onEdit={() => onEdit(1)}>{values.name.trim() || '—'}</ReviewRow>
        <ReviewRow term="Who can play" onEdit={() => onEdit(1)}>{genderText(values.gender)}</ReviewRow>
        <ReviewRow term="Cover picture" onEdit={() => onEdit(1)}>{cover ? 'Chosen' : 'None: a stock picture is shown'}</ReviewRow>
        <ReviewRow term="Format" onEdit={() => onEdit(2)}>
          {formatLabels[values.format]} · {sizeText(values)} · {halfText(values.halfDurationMinutes)}
        </ReviewRow>
        {league && (
          <ReviewRow term="League rules" onEdit={() => onEdit(2)}>
            {values.legs === '2' ? 'Home and away' : 'Each pair plays once'} · {leaguePoints(values)}
          </ReviewRow>
        )}
        <ReviewRow term="Players per team" onEdit={() => onEdit(2)}>{playerRange(values)}</ReviewRow>
        <ReviewRow term="Dates" onEdit={() => onEdit(3)}>
          {closes ? `Sign-up until ${closes}` : 'Sign-up end not set'} · {starts ? `starts ${starts}` : 'start not set'}{ends && ` · ends ${ends}`}
        </ReviewRow>
      </dl>
    </section>
  );
}

function CreateTournamentWizard() {
  const createTournament = useCreateTournament();
  const openTournament = useOpenTournament();
  const setCover = useTournamentCover();
  const [cover, chooseCover] = useChosenPicture();
  const navigate = useNavigate();
  // the step on screen, the furthest step reached, and where focus goes when a step opens
  const [view, setView] = useState<{ step: number; reached: number; focus: 'heading' | Field | null }>({ step: 1, reached: 1, focus: null });
  const { step, reached } = view;
  const [limits] = useState(() => dateLimits());
  const [suggestion] = useState(() => suggestedDates());
  const heading = useRef<HTMLHeadingElement>(null);
  const { register, handleSubmit, setError, setValue, setFocus, trigger, control, formState: { errors, isSubmitting } } = useForm<TournamentFormValues, unknown, TournamentFormOutput>({
    mode: 'onTouched',
    resolver: zodResolver(tournamentSchema),
    defaultValues: emptyTournament,
  });
  const [format, maxTeams, legs, half, minPlayers, maxPlayers] = useWatch({
    control, name: ['format', 'maxTeams', 'legs', 'halfDurationMinutes', 'minPlayersPerTeam', 'maxPlayersPerTeam'],
  });
  const league = format === 'round_robin';
  const size = teamSizeOf(half, minPlayers, maxPlayers);
  const last = wizardSteps.length;
  const current = wizardSteps[step - 1];

  useEffect(() => {
    if (view.focus === 'heading') heading.current?.focus();
    else if (view.focus) setFocus(view.focus);
  }, [view, setFocus]);

  const move = (to: number, focus: 'heading' | Field = 'heading') => {
    setView((value) => ({ step: to, reached: Math.max(value.reached, to), focus }));
  };

  // Going back is always allowed. Going forward needs this step to be complete.
  const goTo = async (to: number) => {
    if (to < step) return move(to);
    if (to === step || !(await trigger([...current.fields], { shouldFocus: true }))) return;
    move(to);
  };

  const create = handleSubmit(async (values) => {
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
      ...(values.format === 'round_robin' ? {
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

    // The draft exists now; its cover and opening registration are further steps that can fail on their own.
    const created: CreatedTournamentState['created'] = { id: tournament.id, name: tournament.name, opened: false };
    if (cover) {
      try {
        await setCover.mutateAsync({ tournamentId: tournament.id, file: cover.file });
      } catch (error) {
        created.coverError = pictureErrorText(error, COVER_MAX_BYTES, 'Please try again.');
      }
    }
    if (values.openNow) {
      try {
        await openTournament.mutateAsync(tournament.id);
        created.opened = true;
      } catch (error) {
        created.openError = apiErrorText(error, 'Registration could not be opened.');
      }
    }
    navigate(back.to, { state: { created } satisfies CreatedTournamentState });
  }, (problems) => {
    // something on an earlier step is no longer valid, such as a deadline that has passed: open that step
    const target = stepWithError(problems);
    if (!target) return;
    move(target, wizardSteps[target - 1].fields.find((field) => problems[field]));
  });

  // Enter in a field moves to the next step; only the last step creates the tournament.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (step < last) {
      event.preventDefault();
      void goTo(step + 1);
    } else void create(event);
  };

  // set every value first, then check them together, so one field is never checked against an old value of another
  const fill = (values: Partial<TournamentFormValues>) => {
    const fields = Object.keys(values) as Field[];
    for (const field of fields) setValue(field, values[field] as string, { shouldDirty: true, shouldTouch: true });
    void trigger(fields);
  };
  const chooseSize = (choice: TeamSize) => fill({ halfDurationMinutes: choice.half, minPlayersPerTeam: choice.minPlayers, maxPlayersPerTeam: choice.maxPlayers });

  return (
    <div className="@container">
      <div className="grid max-w-[1100px] items-start gap-5 @[860px]:grid-cols-[minmax(0,1fr)_290px]">
        <div className="grid min-w-0 gap-3.5">
          <Stepper step={step} reached={reached} onGo={(to) => void goTo(to)} />
          <form className="min-w-0 rounded-card border border-line bg-white shadow-card" noValidate onSubmit={submit} aria-labelledby="wizard-step-title">
            <div className="grid gap-[18px] p-[22px] phone:p-4">
              <div>
                <p className="text-2xs font-extrabold tracking-[0.08em] text-green uppercase">Step {step} of {last}</p>
                <h2 id="wizard-step-title" ref={heading} tabIndex={-1} className="mt-1 text-[1.25rem] tracking-[-0.02em] focus:outline-none">{current.label}</h2>
                <p className="mt-1 text-sm text-muted">{current.intro}</p>
              </div>

              {step === 1 && (
                <>
                  <AccountInput {...register('name')} id="tournament-name" label="Tournament name" required placeholder="Spring Cup"
                    hint="Short and easy to say. Players see it on every match." error={errors.name?.message} />
                  <AccountField id="tournament-description" label="Description" optional hint="Say where you play, what to bring and anything special."
                    error={errors.description?.message}>
                    {(attributes) => <textarea {...register('description')} {...attributes} rows={3} placeholder="Every Saturday at the city park, 10:00…" />}
                  </AccountField>
                  <div className="workspace-cover-field">
                    <strong>Cover picture <span className="workspace-optional">optional</span></strong>
                    <p>Shown on the tournament's card and behind its name on its page. A wide picture works best. You can add it later.</p>
                    {cover && <div className="workspace-cover-preview"><img src={cover.url} alt="" /></div>}
                    <PicturePicker id="tournament-cover-new" noun="cover picture" mode="choose" maxBytes={COVER_MAX_BYTES} hasPicture={!!cover}
                      onChoose={(file) => chooseCover(file)} onRemove={() => chooseCover(null)} />
                  </div>
                  <ChoiceGroup id="tournament-gender" legend="Who can play" error={errors.gender?.message}
                    hint="Players are checked when they join a team. You can change it while the tournament is a draft.">
                    {genders.map(({ value, copy }) => (
                      <ChoiceCard key={value} registration={register('gender')} value={value} title={whoCanPlay[value]} copy={copy} />
                    ))}
                  </ChoiceGroup>
                </>
              )}

              {step === 2 && (
                <>
                  <ChoiceGroup id="tournament-format" legend="Format">
                    {formats.map(({ value, icon, copy }) => (
                      <ChoiceCard key={value} registration={register('format')} value={value} title={formatLabels[value]} copy={copy} icon={icon} />
                    ))}
                  </ChoiceGroup>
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
                      <div className="grid grid-cols-3 gap-3 small-phone:grid-cols-1">
                        <AccountInput {...register('pointsWin')} id="tournament-points-win" label="Points for a win" optional inputMode="numeric" placeholder="3" error={errors.pointsWin?.message} />
                        <AccountInput {...register('pointsDraw')} id="tournament-points-draw" label="For a draw" optional inputMode="numeric" placeholder="1" error={errors.pointsDraw?.message} />
                        <AccountInput {...register('pointsLoss')} id="tournament-points-loss" label="For a loss" optional inputMode="numeric" placeholder="0" error={errors.pointsLoss?.message} />
                      </div>
                    </>
                  )}
                  <div role="group" aria-labelledby="tournament-size-label" aria-describedby="tournament-size-hint" className="grid gap-[7px]">
                    <p id="tournament-size-label" className="text-base font-semibold">Team size</p>
                    <div className="grid grid-cols-3 gap-2.5 small-phone:grid-cols-1">
                      {teamSizes.map((choice) => {
                        const chosen = size?.id === choice.id;
                        return (
                          <button key={choice.id} type="button" aria-pressed={chosen} onClick={() => chooseSize(choice)}
                            className={`grid min-h-[58px] gap-0.5 rounded-[11px] border px-3 py-2 text-start transition-colors ${
                              chosen ? 'border-green bg-selected shadow-[0_0_0_1px_var(--color-green)]' : 'border-line bg-white hover:border-[#9fac9c]'}`}>
                            <strong className="text-base">{choice.label}</strong>
                            <span className="text-xs text-muted">{matchLength(Number(choice.half))} · {choice.minPlayers}–{choice.maxPlayers} players</span>
                          </button>
                        );
                      })}
                    </div>
                    <p id="tournament-size-hint" className="account-hint">Fills in the match length and the player numbers for you. You can still change them below.</p>
                  </div>
                  <AccountInput {...register('halfDurationMinutes')} id="tournament-half" label="Minutes per half" required inputMode="numeric"
                    hint="Each match has two halves. From 1 to 45." error={errors.halfDurationMinutes?.message} />
                  <div className="account-pair">
                    <AccountInput {...register('minPlayersPerTeam')} id="tournament-min-players" label="Players per team, at least" optional inputMode="numeric" placeholder="1"
                      hint="A team needs this many players before it can register." error={errors.minPlayersPerTeam?.message} />
                    <AccountInput {...register('maxPlayersPerTeam')} id="tournament-max-players" label="Players per team, at most" optional inputMode="numeric" placeholder="11"
                      hint="The team leader included. Leave room for substitutes." error={errors.maxPlayersPerTeam?.message} />
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <div className="flex items-center gap-3 rounded-[11px] border border-[#c8dca0] bg-[#f6fbe9] p-3.5 phone:flex-col phone:items-stretch">
                    <CalendarClock size={20} className="flex-none text-green phone:hidden" aria-hidden="true" />
                    <p className="min-w-0 flex-1 text-sm leading-[1.5] text-ink-soft">
                      <strong className="text-ink">Not sure?</strong> Give teams two weeks to sign up, then start three days later:{' '}
                      sign-up until {formatMoment(suggestion.registrationDeadline)}, first matches on {formatDay(suggestion.startDate)}.
                    </p>
                    <Button onClick={() => fill(suggestion)}>Use these dates</Button>
                  </div>
                  <AccountInput {...register('registrationDeadline')} id="tournament-deadline" label="Registration closes" type="datetime-local" required min={limits.now}
                    hint="Teams can register and invite players until then." error={errors.registrationDeadline?.message} />
                  <div className="account-pair">
                    <AccountInput {...register('startDate')} id="tournament-start" label="Start date" type="date" required min={limits.today}
                      hint="After registration closes." error={errors.startDate?.message} />
                    <AccountInput {...register('endDate')} id="tournament-end" label="End date" type="date" optional min={limits.today}
                      hint="Leave it empty if you are not sure yet." error={errors.endDate?.message} />
                  </div>
                </>
              )}

              {step === 4 && (
                <>
                  <div className="account-pair">
                    <AccountInput {...register('minTeams')} id="tournament-min-teams" label="Minimum teams" optional inputMode="numeric" placeholder="2"
                      hint="You can start once this many teams are accepted. From 2 to 64." error={errors.minTeams?.message} />
                    <AccountInput {...register('maxTeams')} id="tournament-max-teams" label="Maximum teams" optional inputMode="numeric" placeholder="16"
                      hint={teamsHint({ format, maxTeams, legs }) || 'From 2 to 64.'} error={errors.maxTeams?.message} />
                  </div>
                  <label className="flex cursor-pointer items-start gap-[11px] rounded-[11px] border border-line bg-[#fafbf6] px-3.5 py-[13px]">
                    <input type="checkbox" {...register('openNow')} className="m-0 mt-px size-5 flex-none cursor-pointer accent-green" />
                    <span className="grid gap-[3px] text-xs leading-[1.5] text-muted">
                      <strong className="text-base text-ink">Open registration as soon as I create it</strong>
                      Teams can find your tournament and register right away. Leave this off to keep it as a private draft.
                    </span>
                  </label>
                  <Review control={control} cover={!!cover} onEdit={(to) => move(to)} />
                </>
              )}

              {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-b-[10px] border-t border-divider bg-hover-soft px-[22px] py-3 phone:px-4">
              {step > 1
                ? <Button key="back" variant="ghost" disabled={isSubmitting} onClick={() => move(step - 1)}><ArrowLeft size={16} aria-hidden="true" />Back</Button>
                : <span />}
              {step < last
                ? <Button key={`next-${step}`} type="submit" variant="primary">Next: {wizardSteps[step].label}<ArrowRight size={16} aria-hidden="true" /></Button>
                : <Button key="create" type="submit" variant="primary" pending={isSubmitting}>Create tournament</Button>}
            </div>
          </form>
        </div>
        <div className="hidden @[860px]:block @[860px]:self-stretch">
          <LiveSummary control={control} />
        </div>
      </div>
    </div>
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
          <p>Email us at <strong className="wrap-anywhere">{CONTACT_EMAIL}</strong> with a few words about your idea: an administrator can give you the organizer role. Then you create and run your own tournaments here.</p>
        </EmptyState>
        <p className={ui.panelText}>In the meantime, you can join a tournament with your team, or build a new team and invite your friends.</p>
        <div className={ui.buttonRow}>
          <a className={buttonClass('primary')} href={contactMailto('Organizer role request')}><Mail size={16} aria-hidden="true" />Email us</a>
          <ButtonLink to="/tournaments"><Compass size={16} aria-hidden="true" />Find a tournament</ButtonLink>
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
        subtitle="Four short steps. You run it from your dashboard afterwards: accept teams, start it and enter the results." />
      <CreateTournamentWizard />
    </>
  );
}
