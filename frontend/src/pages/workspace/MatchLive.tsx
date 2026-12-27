import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Check, PencilLine, Trophy } from 'lucide-react';
import { useFinishMatch, useRecordEvent, useRemoveEvent } from '../../api/matchQueries';
import type { FinishInput, MatchEventInput } from '../../api/matchQueries';
import type { MatchEvent } from '../../api/matchTypes';
import { LiveTag } from '../../components/matches/MatchParts';
import { Button, ButtonLink, Notice } from '../../components/dashboard/WorkspaceUi';
import { confirmAction } from '../../components/dashboard/dashboardModel';
import { ui } from '../../components/dashboard/uiClasses';
import { EventIcon, PlayerChip, Scoreboard, ScoreLine, Timeline } from './MatchControlParts';
import { describeResult } from './correctionModel';
import {
  clockOf, describeEvent, eventLabels, matchErrorText, maxMinute, otherSide, periodLabels, pitchOf, readPeriods, savePeriods, sideKeys,
} from './matchControl';
import type { Clock, ControlData, EventKind, Periods, Pitch, SideKey } from './matchControl';

const kinds: EventKind[] = ['goal', 'yellow', 'red', 'sub'];
const actionLabels: Record<EventKind, string> = { goal: 'Goal', yellow: 'Yellow card', red: 'Red card', sub: 'Sub' };
const sectionTitle = 'text-2xs font-extrabold tracking-[0.06em] text-muted uppercase';
const bandButton = 'min-h-10 cursor-pointer rounded-full border px-3.5 text-xs font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lime';
const darkButton = `${bandButton} border-white/35 bg-transparent text-white hover:bg-white/10`;
const lightButton = `${bandButton} border-white bg-white text-ink hover:bg-[#e9efe5]`;

type Active = { side: SideKey; kind: EventKind };

// The moment a period starts, read in a click (never while rendering).
function stamped(periods: Periods, key: keyof Periods): Periods {
  return { ...periods, [key]: Date.now() };
}

// The form for one event: players to pick, the minute, save. On a phone it opens as a sheet from the bottom.
function RecordForm({ data, active, pitches, clock, onSaved, onCancel }: {
  data: ControlData;
  active: Active;
  pitches: Record<SideKey, Pitch>;
  clock: Clock;
  onSaved: (event: MatchEvent | undefined, text: string) => void;
  onCancel: () => void;
}) {
  const { match, sides, lineups, nameOf } = data;
  const { side, kind } = active;
  const record = useRecordEvent(match.id);
  const [ownGoal, setOwnGoal] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  const [minute, setMinute] = useState(clock.minute);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  // no event in a minute the clock has not reached yet (and never past the match's last minute)
  const last = Math.min(maxMinute(match), clock.minute);
  const mine = pitches[side];
  const pick = (value: string | null, id: string) => (value === id ? null : id);
  const groups: { label: string; ids: string[]; value: string | null; set: (id: string) => void }[] = [];
  if (kind === 'goal') {
    groups.push({ label: ownGoal ? `Scored by (${sides[otherSide(side)].name})` : 'Scorer', ids: ownGoal ? pitches[otherSide(side)].onPitch : mine.onPitch, value: first, set: (id) => { setFirst(pick(first, id)); setSecond(null); } });
    if (!ownGoal) groups.push({ label: 'Assist (optional)', ids: mine.onPitch.filter((id) => id !== first), value: second, set: (id) => setSecond(pick(second, id)) });
  } else if (kind === 'sub') {
    groups.push({ label: 'Player off', ids: mine.onPitch, value: first, set: (id) => setFirst(pick(first, id)) });
    groups.push({ label: 'Player on', ids: lineups[side].bench.filter((id) => !mine.cameOn.has(id)), value: second, set: (id) => setSecond(pick(second, id)) });
  } else {
    groups.push({ label: 'Player', ids: mine.onPitch, value: first, set: (id) => setFirst(pick(first, id)) });
  }

  const ready = !!first && (kind !== 'sub' || !!second) && minute >= 0 && minute <= last;
  const teamId = sides[side].id;
  const save = () => {
    if (!first || !ready) return;
    let input: MatchEventInput;
    if (kind === 'goal') input = { kind: 'goals', body: { teamId, playerId: first, assistPlayerId: ownGoal ? null : second, minute, ownGoal } };
    else if (kind === 'sub') input = { kind: 'substitutions', body: { teamId, playerOutId: first, playerInId: second ?? '', minute } };
    else input = { kind: 'cards', body: { teamId, playerId: first, card: kind, minute } };
    record.mutate(input, {
      onSuccess: (event) => {
        const who = nameOf(kind === 'sub' ? second ?? '' : first);
        const sentOff = event?.sentOff && kind === 'yellow' ? ` Second yellow: ${who} is sent off.` : '';
        onSaved(event, `${eventLabels[kind]} saved: ${who}, ${minute}'.${sentOff}`);
      },
    });
  };
  const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel(); };

  return (
    <>
      <div aria-hidden="true" className="hidden phone:fixed phone:inset-0 phone:z-30 phone:block phone:bg-deep/50" onClick={onCancel} />
      <div onKeyDown={escape} role="group" aria-labelledby="record-title"
        className="grid gap-3 rounded-[12px] border border-control bg-hover-soft p-3.5 phone:fixed phone:inset-x-0 phone:bottom-0 phone:z-40 phone:max-h-[85svh] phone:overflow-y-auto phone:rounded-b-none phone:rounded-t-[20px] phone:border-0 phone:bg-white phone:px-4 phone:pt-4 phone:pb-[calc(16px+env(safe-area-inset-bottom))] phone:shadow-[0_-10px_30px_#0003]">
        <h3 id="record-title" ref={heading} tabIndex={-1} className="text-base outline-none">{`${eventLabels[kind]} for ${sides[side].name}`}</h3>
        {kind === 'goal' && (
          <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-[18px] accent-green" checked={ownGoal} onChange={() => { setOwnGoal(!ownGoal); setFirst(null); setSecond(null); }} />
            Own goal (scored by the other team)
          </label>
        )}
        {groups.map((group) => (
          <fieldset key={group.label} className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-xs font-bold text-ink-soft">{group.label}</legend>
            {group.ids.length === 0
              ? <p className="text-xs text-muted">{group.label === 'Player on' ? 'No substitutes left on the bench.' : 'Nobody to pick.'}</p>
              : <div className="flex flex-wrap gap-1.5">{group.ids.map((id) => <PlayerChip key={id} name={nameOf(id)} pressed={group.value === id} onClick={() => group.set(id)} />)}</div>}
          </fieldset>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="record-minute" className="text-xs font-bold text-ink-soft">Minute</label>
          <Button size="icon" aria-label="One minute earlier" onClick={() => setMinute(Math.max(0, minute - 1))}>−</Button>
          <input id="record-minute" type="number" inputMode="numeric" min={0} max={last} value={minute}
            onChange={(event) => setMinute(Math.trunc(Number(event.target.value) || 0))}
            className="h-10 w-16 rounded-[10px] border border-control bg-white text-center font-[family-name:var(--heading)] text-[1.375rem] font-extrabold" />
          <Button size="icon" aria-label="One minute later" onClick={() => setMinute(Math.min(last, minute + 1))}>+</Button>
        </div>
        <div className="flex justify-end gap-2 phone:[&>*]:flex-1">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" disabled={!ready} pending={record.isPending} onClick={save}>{`Save ${eventLabels[kind].toLowerCase()}`}</Button>
        </div>
        {(minute < 0 || minute > last) && <p className="text-xs text-danger">The minute must be between 0 and {last}, the clock's minute now.</p>}
        {record.isError && <p className={ui.error} role="alert">{matchErrorText(record.error)}</p>}
      </div>
    </>
  );
}

function TeamPanel({ data, side, pitch, active, hidden, onAction, form }: {
  data: ControlData;
  side: SideKey;
  pitch: Pitch;
  active: Active | null;
  hidden: boolean;
  onAction: (kind: EventKind) => void;
  form: ReactNode;
}) {
  const { sides, lineups, nameOf } = data;
  const benchLeft = lineups[side].bench.filter((id) => !pitch.cameOn.has(id));
  const disabled = (kind: EventKind) => pitch.onPitch.length === 0 || (kind === 'sub' && benchLeft.length === 0);

  return (
    <section aria-labelledby={`team-${side}`} className={`${ui.card} ${ui.panelPadding} grid content-start gap-3.5 ${hidden ? 'phone:hidden' : ''}`}>
      <h2 id={`team-${side}`} className="text-base tracking-[-0.02em]">{sides[side].name}</h2>
      <div className="grid grid-cols-2 gap-2">
        {kinds.map((kind) => {
          const on = active?.side === side && active.kind === kind;
          return (
            <button key={kind} type="button" aria-pressed={on} disabled={disabled(kind)} onClick={() => onAction(kind)}
              className={`flex min-h-[60px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border text-sm font-bold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green disabled:cursor-not-allowed disabled:opacity-45 ${on ? 'border-green bg-selected' : 'border-border bg-white not-disabled:hover:border-green'}`}>
              <EventIcon kind={kind} />{actionLabels[kind]}
            </button>
          );
        })}
      </div>
      {active?.side === side && form}
      <div className="grid gap-1">
        <h3 className={sectionTitle}>{`On the pitch · ${pitch.onPitch.length}`}</h3>
        <ul className="m-0 list-none p-0">
          {pitch.onPitch.map((id) => (
            <li key={id} className="flex min-h-9 items-center gap-2 border-b border-divider text-sm font-semibold">
              <span className="flex-1">{nameOf(id)}</span>
              {pitch.booked.has(id) && <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2 py-0.5 text-2xs font-semibold text-warning"><EventIcon kind="yellow" />Booked</span>}
            </li>
          ))}
        </ul>
        <h3 className={`${sectionTitle} mt-2`}>Bench</h3>
        <ul className="m-0 list-none p-0">
          {lineups[side].bench.length === 0 && <li className="text-xs text-muted">Nobody on the bench.</li>}
          {lineups[side].bench.map((id) => (
            <li key={id} className={`flex min-h-9 items-center gap-2 text-sm ${pitch.cameOn.has(id) ? 'text-muted' : ''}`}>
              <span className="flex-1">{nameOf(id)}</span><span className="text-2xs">{pitch.cameOn.has(id) ? 'Came on' : 'Available'}</span>
            </li>
          ))}
        </ul>
        {pitch.sentOff.length > 0 && <h3 className={`${sectionTitle} mt-2`}>Sent off</h3>}
        <ul className="m-0 list-none p-0">
          {pitch.sentOff.map((id) => (
            <li key={id} className="flex min-h-9 items-center gap-2 text-sm text-danger"><EventIcon kind="red" /><s className="flex-1">{nameOf(id)}</s></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FinishDialog({ data, clock, onClose }: { data: ControlData; clock: Clock; onClose: () => void }) {
  const { match, sides } = data;
  const finish = useFinishMatch(match.id);
  const dialog = useRef<HTMLDialogElement>(null);
  const [penalties, setPenalties] = useState({ home: 0, away: 0 });
  const [decidedBy, setDecidedBy] = useState<'regular' | 'extra_time'>(clock.period === 'extra' ? 'extra_time' : 'regular');
  // Open once. Taking the dialog off the page ends it, so there is nothing to close on the way out: closing would fire
  // onClose and, in React's development double run, shut the dialog straight after it opened.
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const level = match.homeScore === match.awayScore;
  const shootout = match.knockout && level;
  const tiedShootout = shootout && penalties.home === penalties.away;
  const leader = match.homeScore > match.awayScore ? sides.home.name : sides.away.name;
  const step = (side: SideKey, by: number) => setPenalties((value) => ({ ...value, [side]: Math.min(30, Math.max(0, value[side] + by)) }));
  const submit = () => {
    let body: FinishInput = {};
    if (shootout) body = { decidedBy: 'penalties', penaltiesHome: penalties.home, penaltiesAway: penalties.away };
    else if (match.knockout) body = { decidedBy };
    finish.mutate(body, { onSuccess: () => { savePeriods(match.id, null); onClose(); } });
  };

  return (
    <dialog ref={dialog} aria-labelledby="finish-title" onClose={onClose}
      className="m-auto w-[min(520px,calc(100%-32px))] rounded-[18px] border-0 bg-white p-[26px] text-ink shadow-[0_24px_60px_#00000040] backdrop:bg-deep/55 phone:p-5">
      <p className="text-2xs font-extrabold tracking-[0.08em] text-green uppercase">Full time</p>
      <h2 id="finish-title" className="mb-4 text-[1.375rem] tracking-[-0.02em]">End the match?</h2>
      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-[14px] bg-deep px-4 py-3.5 text-white">
        <span className="font-[family-name:var(--heading)] text-xl leading-[1.05] font-extrabold uppercase">{sides.home.name}</span>
        <span className="font-[family-name:var(--heading)] text-[2.75rem] leading-none font-extrabold">{match.homeScore} – {match.awayScore}</span>
        <span className="text-right font-[family-name:var(--heading)] text-xl leading-[1.05] font-extrabold uppercase">{sides.away.name}</span>
      </div>
      {shootout && (
        <div className="mb-4 grid gap-3">
          <p className="rounded-[10px] bg-warning-soft px-3 py-2.5 text-sm text-warning">It&#39;s level, and this is a knockout match, so one team has to go through. Enter the penalty shootout score.</p>
          <div className="grid grid-cols-2 gap-3">
            {sideKeys.map((side) => (
              <div key={side} className="grid justify-items-center gap-2 rounded-[12px] border border-border p-3">
                <span className="text-xs font-bold text-ink-soft">{sides[side].name}</span>
                <div className="flex items-center gap-2.5">
                  <Button size="icon" aria-label={`${sides[side].name}: one penalty less`} onClick={() => step(side, -1)}>−</Button>
                  <span className="min-w-9 text-center font-[family-name:var(--heading)] text-[2.125rem] leading-none font-extrabold">{penalties[side]}</span>
                  <Button size="icon" aria-label={`${sides[side].name}: one penalty more`} onClick={() => step(side, 1)}>+</Button>
                </div>
              </div>
            ))}
          </div>
          <p role="status" className={`text-sm font-bold ${tiedShootout ? 'text-danger' : 'text-positive'}`}>
            {tiedShootout ? 'The penalty scores can’t be level.' : `${penalties.home > penalties.away ? sides.home.name : sides.away.name} go through.`}
          </p>
        </div>
      )}
      {match.knockout && !level && (
        <fieldset className="m-0 mb-4 grid gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-sm font-bold">{`${leader} win. When was it decided?`}</legend>
          <div className="grid grid-cols-2 gap-2">
            {([['regular', 'Normal time'], ['extra_time', 'Extra time']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={decidedBy === value} onClick={() => setDecidedBy(value)}
                className={`min-h-[46px] cursor-pointer rounded-[12px] border text-sm font-bold text-ink focus-visible:outline-3 focus-visible:outline-green ${decidedBy === value ? 'border-green bg-selected' : 'border-border bg-white'}`}>{label}</button>
            ))}
          </div>
        </fieldset>
      )}
      <ul className="mb-4 list-disc pl-[18px] text-sm leading-[1.6] text-ink-soft">
        <li>The score comes from the timeline, so check it first.</li>
        <li>Standings and the bracket update straight away.</li>
        <li>A finished match can&#39;t be reopened.</li>
      </ul>
      {finish.isError && <p className={`${ui.error} mb-3`} role="alert">{matchErrorText(finish.error)}</p>}
      <div className="flex flex-wrap justify-end gap-2.5">
        <Button variant="ghost" onClick={onClose}>Keep playing</Button>
        <Button variant="primary" disabled={tiedShootout} pending={finish.isPending} onClick={submit}>Finish match</Button>
      </div>
    </dialog>
  );
}

// While the match is live: the clock, the score, the actions for each team and the timeline.
export function LiveStage({ data }: { data: ControlData }) {
  const { match, sides, events, lineups, nameOf } = data;
  const remove = useRemoveEvent(match.id);
  const [periods, setPeriods] = useState<Periods>(() => readPeriods(match.id));
  const [now, setNow] = useState(() => Date.now());
  const [active, setActive] = useState<Active | null>(null);
  const [phoneSide, setPhoneSide] = useState<SideKey>('home');
  const [last, setLast] = useState<{ eventId: string; text: string } | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const clock = clockOf(match, periods, now);
  const pitches: Record<SideKey, Pitch> = { home: pitchOf(lineups.home, events), away: pitchOf(lineups.away, events) };
  const half = match.halfDurationMinutes || 45;
  // hint: why the button waits. Half-time and extra time can only start once the half's minutes are played.
  const periodAction: { label: string; key: keyof Periods; hint?: string } | null = clock.period === 'first'
    ? { label: 'Half-time', key: 'halfTimeAt', hint: `Half-time is available after ${half}'.` }
    : clock.period === 'half_time' ? { label: 'Start 2nd half', key: 'secondHalfAt' }
      : clock.period === 'second' && match.knockout ? { label: 'Start extra time', key: 'extraTimeAt', hint: `Extra time is available after ${2 * half}'.` }
        : null;
  // the clock shows stoppage time (45+1') once the half's minutes are played
  const periodReady = clock.period === 'half_time' || clock.label.includes('+');
  const startPeriod = (key: keyof Periods) => {
    const next = stamped(periods, key);
    setPeriods(next);
    savePeriods(match.id, next);
    setNow(next[key] ?? now);
  };

  const removeEvent = (event: MatchEvent) => {
    const { title } = describeEvent(event, nameOf);
    if (!confirmAction(`Remove this event: ${title}, ${event.minute}'?`)) return;
    remove.mutate(event.id, { onSuccess: () => setLast((value) => (value?.eventId === event.id ? null : value)) });
  };
  const form = active && (
    <RecordForm key={`${active.side}-${active.kind}`} data={data} active={active} pitches={pitches} clock={clock}
      onCancel={() => setActive(null)}
      onSaved={(event, text) => {
        setActive(null);
        if (event) { setLast({ eventId: event.id, text }); setFocusId(event.id); }
      }} />
  );

  return (
    <>
      <Scoreboard sides={sides}>
        <LiveTag>{`Live · ${periodLabels[clock.period]} · ${clock.label}`}</LiveTag>
        <ScoreLine sides={sides} />
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {periodAction && (
            <button type="button" className={`${darkButton} disabled:cursor-not-allowed disabled:opacity-50`} disabled={!periodReady}
              aria-describedby={periodReady ? undefined : 'period-hint'} onClick={() => startPeriod(periodAction.key)}>
              {periodAction.label}
            </button>
          )}
          <button type="button" className={lightButton} onClick={() => setFinishing(true)}>End match</button>
        </div>
        {periodAction?.hint && !periodReady && <p id="period-hint" className="m-0 text-center text-xs text-white/75">{periodAction.hint}</p>}
      </Scoreboard>

      {last && (
        <div role="status" className={`${ui.card} mb-4 flex items-center gap-3 py-2 pr-2 pl-4`}>
          <Check size={18} aria-hidden="true" className="flex-none text-green" />
          <span className="flex-1 text-sm">{last.text}</span>
          <Button pending={remove.isPending} onClick={() => remove.mutate(last.eventId, { onSuccess: () => setLast(null) })}>Undo</Button>
        </div>
      )}

      <div role="group" aria-label="Team" className="mb-3 hidden grid-cols-2 rounded-full bg-sage p-1 phone:grid">
        {sideKeys.map((side) => (
          <button key={side} type="button" aria-pressed={phoneSide === side} onClick={() => { setPhoneSide(side); setActive(null); }}
            className={`min-h-10 cursor-pointer rounded-full border-0 px-2 text-sm font-bold focus-visible:outline-3 focus-visible:outline-green ${phoneSide === side ? 'bg-white text-ink' : 'bg-transparent text-ink-soft'}`}>
            {sides[side].name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] items-start gap-4 tablet:grid-cols-2 phone:grid-cols-1">
        <TeamPanel data={data} side="home" pitch={pitches.home} active={active} hidden={phoneSide !== 'home'} form={form}
          onAction={(kind) => setActive(active?.side === 'home' && active.kind === kind ? null : { side: 'home', kind })} />
        <div className="tablet:order-last tablet:col-span-2 phone:col-span-1">
          <Timeline events={events} homeTeamId={match.homeTeamId} nameOf={nameOf} onRemove={removeEvent} focusId={focusId}
            error={remove.isError ? <p className={ui.error} role="alert">{matchErrorText(remove.error)}</p> : null} />
        </div>
        <TeamPanel data={data} side="away" pitch={pitches.away} active={active} hidden={phoneSide !== 'away'} form={form}
          onAction={(kind) => setActive(active?.side === 'away' && active.kind === kind ? null : { side: 'away', kind })} />
      </div>

      {finishing && <FinishDialog data={data} clock={clock} onClose={() => setFinishing(false)} />}
    </>
  );
}

const correctedDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// After the final whistle: the result and the timeline, read only. An admin or the tournament's creator can correct it.
export function FinishedStage({ data, onCorrect, saved = false }: { data: ControlData; onCorrect?: () => void; saved?: boolean }) {
  const { match, sides, events, nameOf, tournamentPath } = data;

  return (
    <>
      <Scoreboard sides={sides}>
        <span className="text-xs font-bold text-lime">{match.awarded ? 'Full time · awarded' : 'Full time'}</span>
        <ScoreLine sides={sides} />
      </Scoreboard>
      {saved
        ? <Notice icon={PencilLine}>Correction saved. The table, the bracket and the statistics update in a moment, and the players of both teams are told.</Notice>
        : <Notice icon={Trophy}>{`Full time. ${describeResult(match, sides)}. Standings and the bracket are up to date.`}</Notice>}
      {match.correctedAt && (
        <div className={`${ui.card} mb-4 flex items-start gap-3 px-4 py-3`}>
          <PencilLine size={18} aria-hidden="true" className="mt-0.5 flex-none text-green" />
          <p className="min-w-0 text-sm leading-[1.5] wrap-anywhere">
            <strong>{`Result corrected on ${correctedDate.format(new Date(match.correctedAt))}.`}</strong>
            {match.correctionReason && <span className="text-ink-soft">{` Reason: ${match.correctionReason}`}</span>}
          </p>
        </div>
      )}
      <div className={`${ui.buttonRow} mb-4`}>
        <ButtonLink variant="primary" to={tournamentPath}>Back to the tournament</ButtonLink>
        {onCorrect && <Button onClick={onCorrect}><PencilLine size={15} aria-hidden="true" />Correct result</Button>}
        <ButtonLink variant="ghost" to={`/matches/${match.id}`}>Public match page</ButtonLink>
      </div>
      <Timeline events={events} homeTeamId={match.homeTeamId} nameOf={nameOf} />
    </>
  );
}
