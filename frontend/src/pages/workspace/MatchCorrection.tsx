import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ArrowRight, PencilLine, Plus, RotateCcw, X } from 'lucide-react';
import { useCorrectMatch } from '../../api/matchQueries';
import { sortEvents } from '../../api/matchSocket';
import type { MatchEvent } from '../../api/matchTypes';
import { Badge, Button, Notice, Panel } from '../../components/dashboard/WorkspaceUi';
import { confirmAction } from '../../components/dashboard/dashboardModel';
import { ui } from '../../components/dashboard/uiClasses';
import { EventIcon, PlayerChip, Scoreboard, ScoreLine } from './MatchControlParts';
import { maxMinute } from '../../components/matches/matchClock';
import { describeEvent, eventLabels, kindOf, otherSide, secondYellows, sideKeys } from './matchControl';
import type { ControlData, SideKey } from './matchControl';
import {
  REASON_MAX, addedInOrder, correctionBody, correctionErrorText, describeResult, draftTimeline, initialDecision, pitchAt, previewResult,
  resultChanged, timelineProblem,
} from './correctionModel';
import type { AddedEvent, Decision, Draft } from './correctionModel';

type AddKind = 'goal' | 'yellow' | 'red';
const addKinds: AddKind[] = ['goal', 'yellow', 'red'];
const sectionTitle = 'text-2xs font-extrabold tracking-[0.06em] text-muted uppercase';
const choice = (on: boolean) => `min-h-[46px] cursor-pointer rounded-[12px] border px-3 text-sm font-bold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green ${on ? 'border-green bg-selected' : 'border-border bg-white hover:border-green'}`;

// The form for a goal or a card to add: the minute first, because it decides who was on the pitch.
function AddForm({ data, side, kind, timeline, onAdd, onCancel }: {
  data: ControlData;
  side: SideKey;
  kind: AddKind;
  timeline: readonly MatchEvent[];
  onAdd: (item: AddedEvent) => void;
  onCancel: () => void;
}) {
  const { match, sides, lineups, nameOf } = data;
  const last = maxMinute(match);
  const [minute, setMinute] = useState(Math.min(last, 2 * (match.halfDurationMinutes || 45)));
  const [ownGoal, setOwnGoal] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const minuteOk = Number.isInteger(minute) && minute >= 0 && minute <= last;
  const pitches = pitchAt(lineups, timeline, minuteOk ? minute : last);
  const mine = pitches[side];
  const scorers = kind === 'goal' && ownGoal ? pitches[otherSide(side)].onPitch : mine.onPitch;
  // a pick made at another minute may not fit this one
  const player = first && scorers.includes(first) ? first : null;
  const assists = kind === 'goal' && !ownGoal ? mine.onPitch.filter((id) => id !== player) : [];
  const assist = second && assists.includes(second) ? second : null;
  const label = kind === 'goal' ? 'Goal' : eventLabels[kind];
  const ready = !!player && minuteOk;

  const add = () => {
    if (!player || !ready) return;
    onAdd({
      key: `new-${crypto.randomUUID()}`,
      type: kind === 'goal' ? 'goal' : 'card',
      teamId: sides[side].id,
      playerId: player,
      assistPlayerId: kind === 'goal' && !ownGoal ? assist : null,
      ownGoal: kind === 'goal' && ownGoal,
      card: kind === 'goal' ? null : kind,
      minute,
    });
  };
  const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel(); };
  const chipName = (id: string) => `${nameOf(id)}${kind === 'yellow' && mine.booked.has(id) ? ' · booked' : ''}`;

  return (
    <div role="group" aria-labelledby="add-title" onKeyDown={escape} className="mt-3 grid gap-3 rounded-[12px] border border-control bg-hover-soft p-3.5">
      <h3 id="add-title" ref={heading} tabIndex={-1} className="text-base outline-none">{`${label} for ${sides[side].name}`}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="add-minute" className="text-xs font-bold text-ink-soft">Minute</label>
        <Button size="icon" aria-label="One minute earlier" onClick={() => setMinute(Math.max(0, minute - 1))}>−</Button>
        <input id="add-minute" type="number" inputMode="numeric" min={0} max={last} value={minute}
          onChange={(event) => setMinute(Math.trunc(Number(event.target.value) || 0))}
          className="h-10 w-16 rounded-[10px] border border-control bg-white text-center font-[family-name:var(--heading)] text-[1.375rem] font-extrabold" />
        <Button size="icon" aria-label="One minute later" onClick={() => setMinute(Math.min(last, minute + 1))}>+</Button>
      </div>
      {!minuteOk && <p className="text-xs text-danger">The minute must be between 0 and {last} in this match.</p>}
      {kind === 'goal' && (
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="size-[18px] accent-green" checked={ownGoal} onChange={() => setOwnGoal(!ownGoal)} />
          Own goal (scored by the other team)
        </label>
      )}
      <fieldset className="m-0 grid gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-xs font-bold text-ink-soft">
          {kind !== 'goal' ? `Player on the pitch at ${minute}'` : ownGoal ? `Scored by (${sides[otherSide(side)].name})` : 'Scorer'}
        </legend>
        {scorers.length === 0
          ? <p className="text-xs text-muted">Nobody of this team was on the pitch at that minute.</p>
          : <div className="flex flex-wrap gap-1.5">{scorers.map((id) => <PlayerChip key={id} name={chipName(id)} pressed={player === id} onClick={() => setFirst(player === id ? null : id)} />)}</div>}
      </fieldset>
      {kind === 'goal' && !ownGoal && (
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-xs font-bold text-ink-soft">Assist (optional)</legend>
          {assists.length === 0
            ? <p className="text-xs text-muted">Nobody else to pick.</p>
            : <div className="flex flex-wrap gap-1.5">{assists.map((id) => <PlayerChip key={id} name={nameOf(id)} pressed={assist === id} onClick={() => setSecond(assist === id ? null : id)} />)}</div>}
        </fieldset>
      )}
      <div className="flex justify-end gap-2 phone:[&>*]:flex-1">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={!ready} onClick={add}><Plus size={16} aria-hidden="true" />{`Add ${label.toLowerCase()}`}</Button>
      </div>
    </div>
  );
}

// Every event, latest first, with what the correction does to it: removed (and can be kept again) or new.
function DraftTimeline({ data, draft, timeline, problemId, onToggle, onDrop }: {
  data: ControlData;
  draft: Draft;
  timeline: readonly MatchEvent[];
  problemId: string | null;
  onToggle: (event: MatchEvent) => void;
  onDrop: (key: string) => void;
}) {
  const { match, sides, events, nameOf } = data;
  const newIds = new Set(draft.added.map((item) => item.key));
  const removedRows = events.filter((event) => draft.removed.has(event.id));
  const rows = sortEvents([...timeline, ...removedRows]).reverse();
  const sentOff = secondYellows(timeline);

  return (
    <Panel title="Timeline" count={timeline.length} className="min-w-0">
      <p className={ui.panelText}>Remove a wrong goal or card, or add a missing one. To change a goal, remove it and add the right one.</p>
      {/* each event on its team's side; on a phone one column, with the team named */}
      {rows.length === 0
        ? <p className="mt-4 text-center text-sm text-muted">No goals, cards or substitutions.</p>
        : (
          <ol className="m-0 list-none p-0">
            {rows.map((event) => {
              const kind = kindOf(event);
              const home = event.teamId === match.homeTeamId;
              const removed = draft.removed.has(event.id);
              const added = newIds.has(event.id);
              const { title, detail } = describeEvent(event, nameOf, !removed && sentOff.has(event.id));
              const what = `${eventLabels[kind].toLowerCase()}, ${title}, ${event.minute}'`;
              return (
                <li key={event.id}
                  className={`grid min-h-[58px] grid-cols-[minmax(0,1fr)_52px_minmax(0,1fr)] items-center border-b border-divider phone:grid-cols-[50px_minmax(0,1fr)] phone:py-1.5 ${added ? 'bg-[#f6fbe9]' : ''} ${event.id === problemId ? 'outline-2 -outline-offset-2 outline-danger' : ''}`}>
                  <span className={`col-start-2 row-start-1 justify-self-center rounded-full phone:col-start-1 px-2.5 py-0.5 font-[family-name:var(--heading)] text-[1.0625rem] font-extrabold ${removed ? 'bg-transparent text-muted line-through' : 'bg-surface'}`}>{event.minute}&#39;</span>
                  <div className={`row-start-1 flex min-w-0 items-center gap-2 phone:col-start-2 phone:flex-row phone:text-left ${home ? 'col-start-1 flex-row-reverse text-right' : 'col-start-3'}`}>
                    <span className={`grid w-5 flex-none place-items-center ${removed ? 'opacity-40' : ''}`}><EventIcon kind={kind} /></span>
                    <span className={`grid min-w-0 gap-0.5 phone:flex-1 phone:justify-items-start ${home ? 'justify-items-end' : 'justify-items-start'}`}>
                      <strong className={`text-sm leading-[1.3] wrap-anywhere ${removed ? 'text-muted line-through' : ''}`}>{title}</strong>
                      <span className="text-2xs text-muted">{detail}<span className="hidden phone:inline">{` · ${(home ? sides.home : sides.away).name}`}</span></span>
                      {removed && <Badge tone="negative">Removed</Badge>}
                      {added && <Badge tone="positive">New</Badge>}
                    </span>
                    {kind !== 'sub' && (
                      <button type="button"
                        onClick={() => (added ? onDrop(event.id) : onToggle(event))}
                        aria-label={removed ? `Keep ${what}` : added ? `Take back the new ${what}` : `Remove ${what}`}
                        title={removed ? 'Keep it' : 'Remove'}
                        className={`grid size-9 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent phone:ml-auto focus-visible:outline-3 focus-visible:outline-green ${removed ? 'text-green hover:bg-selected' : 'text-muted hover:bg-surface hover:text-danger'}`}>
                        {removed ? <RotateCcw size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      <p className="mt-2.5 text-center text-xs text-muted">Kick-off · substitutions can’t be corrected</p>
    </Panel>
  );
}

function ResultPanel({ data, decision, onChange, level }: {
  data: ControlData;
  decision: Decision;
  onChange: (decision: Decision) => void;
  level: boolean;
}) {
  const { match, sides } = data;
  const step = (side: SideKey, by: number) =>
    onChange({ ...decision, penalties: { ...decision.penalties, [side]: Math.min(30, Math.max(0, decision.penalties[side] + by)) } });
  const awards: { value: string | null; label: string }[] = [
    { value: null, label: 'The score decides' },
    { value: sides.home.id, label: `Award to ${sides.home.name}` },
    { value: sides.away.id, label: `Award to ${sides.away.name}` },
  ];

  return (
    <Panel title="Result" className="min-w-0">
      <fieldset className="m-0 mt-3 grid gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-sm font-bold">Who wins?</legend>
        <div className="grid gap-2">
          {awards.map(({ value, label }) => (
            <button key={label} type="button" aria-pressed={decision.awardedTo === value} className={`${choice(decision.awardedTo === value)} text-left wrap-anywhere`}
              onClick={() => onChange({ ...decision, awardedTo: value })}>{label}</button>
          ))}
        </div>
        <p className="text-xs leading-[1.5] text-muted">Award the win when a team is disqualified or a result is overturned: that team wins whatever the score.</p>
      </fieldset>

      {!decision.awardedTo && match.knockout && level && (
        <div className="mt-4 grid gap-3">
          <p className="rounded-[10px] bg-warning-soft px-3 py-2.5 text-sm text-warning">The score is level in a knockout match: enter the penalty shootout score.</p>
          <div className="grid grid-cols-2 gap-3">
            {sideKeys.map((side) => (
              <div key={side} className="grid justify-items-center gap-2 rounded-[12px] border border-border p-3">
                <span className="text-center text-xs font-bold text-ink-soft wrap-anywhere">{sides[side].name}</span>
                <div className="flex items-center gap-2.5">
                  <Button size="icon" aria-label={`${sides[side].name}: one penalty less`} onClick={() => step(side, -1)}>−</Button>
                  <span className="min-w-9 text-center font-[family-name:var(--heading)] text-[2.125rem] leading-none font-extrabold" aria-live="polite">{decision.penalties[side]}</span>
                  <Button size="icon" aria-label={`${sides[side].name}: one penalty more`} onClick={() => step(side, 1)}>+</Button>
                </div>
              </div>
            ))}
          </div>
          {decision.penalties.home === decision.penalties.away && <p className="text-sm font-bold text-danger">The penalty scores can’t be level.</p>}
        </div>
      )}

      {!decision.awardedTo && match.knockout && !level && (
        <fieldset className="m-0 mt-4 grid gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-sm font-bold">When was it decided?</legend>
          <div className="grid grid-cols-2 gap-2">
            {([['regular', 'Normal time'], ['extra_time', 'Extra time']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={decision.decidedBy === value} className={choice(decision.decidedBy === value)}
                onClick={() => onChange({ ...decision, decidedBy: value })}>{label}</button>
            ))}
          </div>
        </fieldset>
      )}
    </Panel>
  );
}

// A finished match, corrected: the timeline with what changes, the result, a reason, then one save.
export function CorrectionStage({ data, onDone, onCancel }: { data: ControlData; onDone: () => void; onCancel: () => void }) {
  const { match, sides, events, lineups, nameOf } = data;
  const correct = useCorrectMatch(match.id);
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(new Set());
  const [added, setAdded] = useState<AddedEvent[]>([]);
  const [decision, setDecision] = useState<Decision>(() => initialDecision(match));
  const [adding, setAdding] = useState<{ side: SideKey; kind: AddKind } | null>(null);
  const [reason, setReason] = useState('');

  // someone else may have corrected it meanwhile: only events that still exist can be removed
  const removed = new Set([...removedIds].filter((id) => events.some((event) => event.id === id)));
  const draft: Draft = { removed, added, decision };
  const timeline = draftTimeline(match, events, draft);
  const result = previewResult(match, timeline, decision);
  const problem = timelineProblem(match, lineups, timeline, nameOf);
  const level = result.homeScore === result.awayScore;
  const tiedShootout = result.decidedBy === 'penalties' && result.penaltiesHome === result.penaltiesAway;
  const changedResult = resultChanged(match, result);
  const changed = removed.size > 0 || added.length > 0 || changedResult;
  const reasonText = reason.trim();
  const blocker = !changed ? 'Make a change first.' : problem ? 'Fix the timeline first.' : tiedShootout ? 'The penalty scores can’t be level.'
    : !reasonText ? 'Give a reason to save.' : null;

  const preview = { home: { ...sides.home, score: result.homeScore }, away: { ...sides.away, score: result.awayScore } };
  const scoreChanged = result.homeScore !== match.homeScore || result.awayScore !== match.awayScore;
  const winnerName = (id: string | null) => (id === sides.home.id ? sides.home.name : id === sides.away.id ? sides.away.name : null);
  const describe = (event: MatchEvent) => {
    const { title } = describeEvent(event, nameOf);
    return `${eventLabels[kindOf(event)].toLowerCase()}: ${title}, ${event.minute}'`;
  };
  const changes = [
    ...events.filter((event) => removed.has(event.id)).map((event) => `Remove ${describe(event)}`),
    ...timeline.filter((event) => added.some((item) => item.key === event.id)).map((event) => `Add ${describe(event)}`),
    ...(scoreChanged ? [`Score: ${match.homeScore} – ${match.awayScore} → ${result.homeScore} – ${result.awayScore}`] : []),
    ...(changedResult ? [`Result: ${describeResult(match, sides)} → ${describeResult(result, sides)}`] : []),
  ];
  const oldWinner = winnerName(match.winnerTeamId);
  const newWinner = winnerName(result.winnerTeamId);
  const movesOn = match.knockout && oldWinner && newWinner && oldWinner !== newWinner;

  const leave = () => {
    if (changed && !confirmAction('Leave without saving this correction?')) return;
    onCancel();
  };
  const toggle = (event: MatchEvent) => setRemovedIds((value) => {
    const next = new Set(value);
    if (next.has(event.id)) next.delete(event.id); else next.add(event.id);
    return next;
  });
  const save = () => {
    if (blocker) return;
    correct.mutate(correctionBody(match, draft, result, reasonText), { onSuccess: onDone });
  };

  return (
    <>
      <Scoreboard sides={preview}>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-lime"><PencilLine size={14} aria-hidden="true" />Correcting the result</span>
        <ScoreLine sides={preview} />
        <span className="text-xs text-white/75">{scoreChanged ? `Was ${match.homeScore} – ${match.awayScore}` : 'Full time'}</span>
      </Scoreboard>
      <Notice icon={PencilLine}>
        The score is counted again from the goals in the timeline. When you save, the table, the bracket and the statistics update, and the players of both teams are told.
      </Notice>

      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-4 tablet:grid-cols-1">
        <div className="grid min-w-0 gap-4">
          {problem && <p className={`${ui.error} !mt-0`} role="alert">{problem.text}</p>}
          <DraftTimeline data={data} draft={draft} timeline={timeline} problemId={problem?.eventId ?? null} onToggle={toggle}
            onDrop={(key) => setAdded((value) => value.filter((item) => item.key !== key))} />
        </div>

        <div className="grid min-w-0 gap-4">
          <Panel title="Add a goal or a card" className="min-w-0">
            <div className="mt-3 grid gap-3">
              {sideKeys.map((side) => (
                <div key={side} className="grid gap-2">
                  <h3 className={sectionTitle}>{sides[side].name}</h3>
                  <div className="grid grid-cols-3 gap-2 small-phone:grid-cols-1">
                    {addKinds.map((kind) => {
                      const on = adding?.side === side && adding.kind === kind;
                      return (
                        <button key={kind} type="button" aria-pressed={on} onClick={() => setAdding(on ? null : { side, kind })}
                          className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] border px-2 text-sm font-bold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green ${on ? 'border-green bg-selected' : 'border-border bg-white hover:border-green'}`}>
                          <EventIcon kind={kind} />{kind === 'goal' ? 'Goal' : kind === 'yellow' ? 'Yellow' : 'Red'}
                        </button>
                      );
                    })}
                  </div>
                  {adding?.side === side && (
                    <AddForm key={`${adding.side}-${adding.kind}`} data={data} side={adding.side} kind={adding.kind} timeline={timeline}
                      onCancel={() => setAdding(null)}
                      onAdd={(item) => { setAdded((value) => addedInOrder([...value, item])); setAdding(null); }} />
                  )}
                </div>
              ))}
            </div>
          </Panel>

          <ResultPanel data={data} decision={decision} onChange={setDecision} level={level} />

          <Panel title="Save the correction" className="min-w-0">
            <h3 className={`${sectionTitle} mt-3`}>What changes</h3>
            {changes.length === 0
              ? <p className="mt-1.5 text-sm text-muted">Nothing yet.</p>
              : (
                <ul className="mt-1.5 grid list-none gap-1.5 p-0">
                  {changes.map((line, index) => (
                    <li key={`${index}-${line}`} className="flex items-start gap-2 text-sm leading-[1.45]"><ArrowRight size={14} aria-hidden="true" className="mt-[3px] flex-none text-green" /><span className="min-w-0 wrap-anywhere">{line}</span></li>
                  ))}
                </ul>
              )}
            {movesOn && <p className="mt-2 rounded-[10px] bg-warning-soft px-3 py-2 text-xs leading-[1.5] text-warning">{`${newWinner} take the place of ${oldWinner} in the next round. That is refused once the next match has started.`}</p>}

            <label htmlFor="correction-reason" className="mt-4 block text-sm font-bold">Reason <span className="font-normal text-muted">(the players see it)</span></label>
            <textarea id="correction-reason" rows={3} maxLength={REASON_MAX} value={reason} onChange={(event) => setReason(event.target.value)}
              aria-describedby="correction-reason-count" placeholder="Wrong scorer entered at the match, checked with the referee…"
              className="mt-1.5 w-full resize-y rounded-[10px] border font-[family-name:inherit] border-control bg-white px-3 py-2.5 text-sm leading-[1.5] text-ink focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-green" />
            <p id="correction-reason-count" className="mt-1 text-right text-2xs text-muted">{`${reason.length}/${REASON_MAX}`}</p>

            {correct.isError && <p className={ui.error} role="alert">{correctionErrorText(correct.error)}</p>}
            <div className={`${ui.buttonRow} justify-end phone:[&>*]:flex-1`}>
              <Button variant="ghost" onClick={leave}>Cancel</Button>
              <Button variant="primary" disabled={!!blocker} pending={correct.isPending} onClick={save}>Save correction</Button>
            </div>
            {blocker && <p className="mt-2 text-right text-xs text-muted">{blocker}</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
