import { useState } from 'react';
import { Users } from 'lucide-react';
import type { TeamMember } from '../../api/competitionTypes';
import { useSaveLineup, useStartMatch } from '../../api/matchQueries';
import type { Lineup } from '../../api/matchTypes';
import type { Side } from '../../components/matches/matchModel';
import { Badge, Button, EmptyState } from '../../components/dashboard/WorkspaceUi';
import { confirmAction, formatDateTime } from '../../components/dashboard/dashboardModel';
import { ui } from '../../components/dashboard/uiClasses';
import { Scoreboard } from './MatchControlParts';
import { lineupOf, matchErrorText, rolesFrom, savePeriods, sideKeys } from './matchControl';
import type { ControlData, Role, SideKey } from './matchControl';

const roleLabels: [Role, string][] = [['starter', 'Starter'], ['bench', 'Bench'], ['out', 'Out']];

const sameLineup = (a: Lineup, b: Lineup) =>
  a.starters.length === b.starters.length && a.bench.length === b.bench.length
  && a.starters.every((id) => b.starters.includes(id)) && a.bench.every((id) => b.bench.includes(id));

function TeamLineup({ matchId, side, roster, roles, saved, expected, nameOf, onRole }: {
  matchId: string;
  side: Side;
  roster: TeamMember[];
  roles: Record<string, Role>;
  saved: Lineup;
  expected: number;
  nameOf: (id: string) => string;
  onRole: (userId: string, role: Role) => void;
}) {
  const save = useSaveLineup(matchId);
  const draft = lineupOf(roles, side.id);
  const starters = draft.starters.length;
  const isSaved = saved.starters.length > 0 && sameLineup(draft, saved);
  const note = isSaved ? 'Saved. Players can see it in their notifications.'
    : starters === 0 ? 'Pick at least one starter.'
      : starters === expected ? 'Not saved yet.' : `Not saved yet. Teams usually start ${expected}.`;

  return (
    <section aria-labelledby={`lineup-${side.id}`} className={`${ui.card} overflow-hidden`}>
      <div className="flex flex-wrap items-center gap-2.5 border-b border-divider px-[18px] py-4">
        <h2 id={`lineup-${side.id}`} className="flex-1 text-base tracking-[-0.02em]">{side.name}</h2>
        <Badge tone={starters === expected ? 'positive' : 'warning'}>{`Starters ${starters}/${expected} · Bench ${draft.bench.length}`}</Badge>
      </div>
      {roster.length === 0
        ? <div className="p-[18px]"><EmptyState icon={Users} compact>This team has no players yet.</EmptyState></div>
        : (
          <ul className="m-0 list-none px-[18px] py-1">
            {roster.map(({ userId, isCaptain }) => {
              const name = nameOf(userId);
              return (
                <li key={userId} className="flex min-h-[52px] flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-divider py-1.5 last:border-b-0">
                  <span className="min-w-[8rem] flex-1 text-sm font-semibold">
                    {name}{isCaptain && <span className="ml-2 text-2xs font-bold text-muted">Captain</span>}
                  </span>
                  <div role="group" aria-label={name} className="flex gap-0.5 rounded-full bg-surface p-[3px]">
                    {roleLabels.map(([role, label]) => {
                      const on = roles[userId] === role;
                      return (
                        <button key={role} type="button" aria-pressed={on} onClick={() => onRole(userId, role)}
                          className={`min-h-9 cursor-pointer rounded-full border-0 px-3.5 text-xs font-bold focus-visible:outline-3 focus-visible:outline-green ${on ? (role === 'starter' ? 'bg-green text-white' : 'bg-white text-ink shadow-card') : 'bg-transparent text-muted hover:text-ink'}`}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-line bg-hover-soft px-[18px] py-3">
        <span className={`flex-1 text-xs ${isSaved ? 'text-positive' : 'text-warning'}`} role="status">{note}</span>
        <Button variant="secondary" pending={save.isPending} disabled={isSaved || starters === 0}
          onClick={() => save.mutate(draft)}>{isSaved ? 'Saved' : 'Save lineup'}</Button>
      </div>
      {save.isError && <p className={`${ui.error} mx-[18px] mb-3`} role="alert">{matchErrorText(save.error)}</p>}
    </section>
  );
}

// Before kick-off: who starts and who waits on the bench, then kick-off.
export function LineupStage({ data }: { data: ControlData }) {
  const { match, sides, lineups, rosters, nameOf, expectedStarters } = data;
  const start = useStartMatch(match.id);
  const [roles, setRoles] = useState<Record<SideKey, Record<string, Role>>>(() => ({
    home: rolesFrom(rosters.home, lineups.home),
    away: rolesFrom(rosters.away, lineups.away),
  }));
  const waiting = sideKeys.filter((side) => {
    const saved = lineups[side];
    return saved.starters.length === 0 || !sameLineup(lineupOf(roles[side], sides[side].id), saved);
  });
  const ready = waiting.length === 0;

  const kickOff = () => {
    if (!confirmAction('Kick off now? The clock starts and fans see the match as live.')) return;
    start.mutate(undefined, { onSuccess: () => savePeriods(match.id, null) });
  };

  return (
    <>
      <Scoreboard sides={sides}>
        <span className="text-xs font-bold text-lime">{match.scheduledAt ? 'Kick-off' : 'No date yet'}</span>
        <span className="font-[family-name:var(--heading)] text-[2.5rem] leading-none font-extrabold phone:text-[1.75rem]">
          {match.scheduledAt ? formatDateTime(match.scheduledAt) : 'vs'}
        </span>
      </Scoreboard>
      <p className="mb-4 text-base text-ink-soft">
        Pick who starts and who waits on the bench for each team, then save. Players get a notification when their team&#39;s lineup is saved.
      </p>
      <div className="grid grid-cols-2 items-start gap-4 tablet:grid-cols-1">
        {sideKeys.map((side) => (
          <TeamLineup key={side} matchId={match.id} side={sides[side]} roster={rosters[side]} roles={roles[side]} saved={lineups[side]}
            expected={expectedStarters} nameOf={nameOf}
            onRole={(userId, role) => setRoles((all) => ({ ...all, [side]: { ...all[side], [userId]: role } }))} />
        ))}
      </div>
      <div className={`${ui.card} mt-4 flex flex-wrap items-center gap-3.5 px-[18px] py-3.5`}>
        <div className="grid min-w-[15rem] flex-1 gap-0.5">
          <strong className="text-base">{ready ? 'Both lineups are saved' : 'Kick off once both lineups are saved'}</strong>
          <span className="text-xs text-muted">
            {ready ? 'Kick-off starts the clock. Fans see the match as live straight away.' : `Waiting for: ${waiting.map((side) => sides[side].name).join(' and ')}`}
          </span>
        </div>
        <Button variant="primary" disabled={!ready} pending={start.isPending} onClick={kickOff}>Kick off</Button>
      </div>
      {start.isError && <p className={ui.error} role="alert">{matchErrorText(start.error)}</p>}
    </>
  );
}
