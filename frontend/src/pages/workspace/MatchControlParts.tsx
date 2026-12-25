import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { sortEvents } from '../../api/matchSocket';
import type { MatchEvent } from '../../api/matchTypes';
import { Crest } from '../../components/matches/MatchParts';
import type { Side, Sides } from '../../components/matches/matchModel';
import { Panel } from '../../components/dashboard/WorkspaceUi';
import { describeEvent, eventLabels, kindOf, secondYellows } from './matchControl';
import type { EventKind } from './matchControl';

function Team({ side, end = false }: { side: Side; end?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-3.5 phone:flex-col phone:gap-1.5 phone:text-center [&_.match-crest]:w-11 phone:[&_.match-crest]:w-9 ${end ? 'flex-row-reverse text-right' : ''}`}>
      <Crest team={side} letter />
      <span className="min-w-0 font-[family-name:var(--heading)] text-[1.75rem] leading-[1.05] font-extrabold uppercase wrap-anywhere tablet:text-[1.375rem] phone:text-base">{side.name}</span>
    </div>
  );
}

// The dark band of the match pages: both teams, and what the stage puts in the middle.
export function Scoreboard({ sides, children }: { sides: Sides; children: ReactNode }) {
  return (
    <section aria-label="Match" className="mb-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-5 rounded-[16px] bg-deep px-[26px] py-[22px] text-white phone:gap-2.5 phone:px-3.5 phone:py-4">
      <Team side={sides.home} />
      <div className="flex flex-col items-center gap-1.5 text-center">{children}</div>
      <Team side={sides.away} end />
    </section>
  );
}

export function ScoreLine({ sides }: { sides: Sides }) {
  return (
    <>
      <span className="font-[family-name:var(--heading)] text-[4.5rem] leading-none font-extrabold whitespace-nowrap phone:text-[3.25rem]" aria-hidden="true">
        {sides.home.score} – {sides.away.score}
      </span>
      <span className="visually-hidden" aria-live="polite">{`${sides.home.name} ${sides.home.score}, ${sides.away.name} ${sides.away.score}`}</span>
    </>
  );
}

function Ball() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M12 7.5l4 2.9-1.5 4.6h-5L8 10.4z" />
    </svg>
  );
}

export function EventIcon({ kind }: { kind: EventKind }) {
  if (kind === 'goal') return <Ball />;
  if (kind === 'sub') return <ArrowLeftRight size={18} aria-hidden="true" className="text-green" />;
  return <span aria-hidden="true" className={`inline-block h-4 w-3 rounded-[2px] ${kind === 'red' ? 'bg-[#d64541]' : 'bg-[#f2c230]'}`} />;
}

// Latest first, each event on its team's side. Given onRemove, every event has a remove button.
export function Timeline({ events, homeTeamId, nameOf, onRemove, focusId, error }: {
  events: readonly MatchEvent[];
  homeTeamId: string;
  nameOf: (id: string) => string;
  onRemove?: (event: MatchEvent) => void;
  focusId?: string | null;
  error?: ReactNode;
}) {
  const list = useRef<HTMLOListElement>(null);
  // after a save, the keyboard lands on the new event
  useEffect(() => {
    if (focusId) list.current?.querySelector<HTMLElement>(`[data-event="${focusId}"]`)?.focus();
  }, [focusId, events]);
  const rows = sortEvents(events).reverse();
  const sentOff = secondYellows(events);

  return (
    <Panel title="Timeline" count={events.length} className="min-w-0">
      {error}
      {rows.length === 0
        ? <p className="mt-4 text-center text-sm text-muted">No goals, cards or substitutions yet.</p>
        : (
          <ol ref={list} className="m-0 list-none p-0">
            {rows.map((event) => {
              const kind = kindOf(event);
              const home = event.teamId === homeTeamId;
              const { title, detail } = describeEvent(event, nameOf, sentOff.has(event.id));
              return (
                <li key={event.id} data-event={event.id} tabIndex={-1}
                  className="grid min-h-[54px] grid-cols-[minmax(0,1fr)_52px_minmax(0,1fr)] items-center border-b border-divider outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-green">
                  <span className="col-start-2 row-start-1 justify-self-center rounded-full bg-surface px-2.5 py-0.5 font-[family-name:var(--heading)] text-[1.0625rem] font-extrabold">{event.minute}&#39;</span>
                  <div className={`row-start-1 flex min-w-0 items-center gap-2 ${home ? 'col-start-1 flex-row-reverse text-right' : 'col-start-3'}`}>
                    <span className="grid w-5 flex-none place-items-center"><EventIcon kind={kind} /></span>
                    <span className="grid min-w-0">
                      <strong className="text-sm leading-[1.3] wrap-anywhere">{title}</strong>
                      <span className="text-2xs text-muted">{detail}</span>
                    </span>
                    {onRemove && (
                      <button type="button" onClick={() => onRemove(event)} aria-label={`Remove ${eventLabels[kind].toLowerCase()}, ${title}, ${event.minute}'`}
                        className="grid size-9 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-surface hover:text-danger focus-visible:outline-3 focus-visible:outline-green">
                        <X size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      <p className="mt-2.5 text-center text-xs text-muted">Kick-off</p>
    </Panel>
  );
}

// A player to pick: a pill that stays pressed while chosen.
export function PlayerChip({ name, pressed, onClick }: { name: string; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick}
      className={`min-h-10 cursor-pointer rounded-full border px-3.5 text-sm font-semibold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green ${pressed ? 'border-[#9fc23a] bg-lime' : 'border-border bg-white hover:border-green'}`}>
      {name}
    </button>
  );
}
