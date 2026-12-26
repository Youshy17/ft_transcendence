import type { ReactNode } from 'react';
import type { FeatureId } from '../data/features';

// Sample screens for the features section. They are pictures of the product: screen readers get one sentence each.
const row = 'flex items-center gap-3 rounded-[9px] bg-[#1f3527] px-3.5 py-2.5 text-sm';

function Picture({ caption, label, children }: { caption: string; label: string; children: ReactNode }) {
  return (
    <div role="img" aria-label={label} className="grid gap-3">
      <p aria-hidden="true" className="text-2xs font-bold tracking-[0.08em] text-[#8fa394] uppercase">Example · {caption}</p>
      {children}
    </div>
  );
}

const quarterFinals = [['Atlas FC', '3'], ['Casa Stars', '0'], ['Sahara Utd', '2'], ['Raja Rovers', '1']] as const;
const semiFinal = [['Atlas FC', '2'], ['Sahara Utd', '1']] as const;
type Line = readonly [string, string];

// one match of the phone bracket: two teams, the winner in lime
function Pairing({ teams }: { teams: readonly [Line, Line] }) {
  const won = Number(teams[0][1]) > Number(teams[1][1]) ? 0 : 1;
  return (
    <div className="grid gap-px overflow-hidden rounded-[9px] bg-[#2a4533] text-xs">
      {teams.map(([team, goals], index) => (
        <div key={team} className={`flex items-center justify-between gap-2 bg-[#1f3527] px-2.5 py-2 ${index === won ? 'font-bold' : 'text-[var(--footer-text)]'}`}>
          <span className="truncate">{team}</span><strong className={index === won ? 'text-lime' : ''}>{goals}</strong>
        </div>
      ))}
    </div>
  );
}

function Stage({ label }: { label: string }) {
  return (
    <p aria-hidden="true" className="mt-1 flex items-center gap-2 text-2xs font-bold tracking-[0.08em] text-[#8fa394] uppercase first:mt-0">
      <span className="h-px w-5 bg-[#3a5a45]" />{label}<span className="h-px w-5 bg-[#3a5a45]" />
    </p>
  );
}
const players = [
  ['AS', 'Amine Saidi', 'Winger'], ['RM', 'Raúl Merino', 'Striker'], ['YB', 'Youssef B.', 'Keeper'],
  ['KO', 'Karim O.', 'Defender'], ['NT', 'Nabil T.', 'Midfield'], ['HE', 'Hamza E.', 'Defender'],
] as const;
const fixtures = [
  { when: 'Live · 63′', home: 'Atlas FC', away: 'Raja Rovers', score: '2 – 1', live: true },
  { when: 'Sat, 18:00', home: 'Casa Stars', away: 'Sahara Utd', score: 'vs', live: false },
  { when: 'Sun, 16:30', home: 'North Stars', away: 'Riverside', score: 'vs', live: false },
  { when: 'Full time', home: 'City FC', away: 'Olympic', score: '0 – 2', live: false },
] as const;
const table = [['Atlas FC', 5, 13], ['Sahara Utd', 5, 11], ['Riverside', 5, 8], ['Casa Stars', 5, 6], ['City FC', 5, 4]] as const;

export function FeaturePreview({ feature }: { feature: FeatureId }) {
  switch (feature) {
    case 'competitions':
      return (
        <Picture caption="Spring Cup bracket" label="Example: a knockout bracket from the quarter-finals to the final, won by Atlas FC.">
          {/* side by side where there is room */}
          <div className="grid grid-cols-3 items-center gap-4 phone:hidden">
            <div className="grid gap-2">
              {quarterFinals.map(([team, goals]) => (
                <div key={team} className={`${row} justify-between`}><span className="truncate">{team}</span><strong className="text-lime">{goals}</strong></div>
              ))}
            </div>
            <div className="grid gap-12">
              {semiFinal.map(([team, goals]) => (
                <div key={team} className={`${row} justify-between`}><span className="truncate">{team}</span><strong className="text-lime">{goals}</strong></div>
              ))}
            </div>
            <div className="rounded-[10px] bg-lime px-3 py-4 text-center text-on-lime">
              <p className="text-2xs font-extrabold tracking-[0.08em] uppercase">Final</p>
              <p className="mt-1.5 font-[family-name:var(--heading)] text-[1.5rem] leading-none font-extrabold">Atlas FC</p>
            </div>
          </div>
          {/* on a phone, one stage under the other, narrower each time: a pyramid down to the final */}
          <div className="hidden justify-items-center gap-1.5 phone:grid">
            <Stage label="Quarter-finals" />
            <div className="grid w-full grid-cols-2 gap-2">
              <Pairing teams={[quarterFinals[0], quarterFinals[1]]} />
              <Pairing teams={[quarterFinals[2], quarterFinals[3]]} />
            </div>
            <Stage label="Semi-final" />
            <div className="w-[60%]"><Pairing teams={semiFinal} /></div>
            <Stage label="Final" />
            <p className="w-[42%] rounded-[10px] bg-lime px-3 py-2.5 text-center font-[family-name:var(--heading)] text-[1.25rem] leading-none font-extrabold text-on-lime">Atlas FC</p>
          </div>
        </Picture>
      );
    case 'teams':
      return (
        <Picture caption="Atlas FC squad" label="Example: a team of six players with their positions.">
          <div className="grid grid-cols-2 gap-2.5 phone:grid-cols-1">
            {players.map(([initials, name, position]) => (
              <div key={name} className={row}>
                <span className="grid size-[34px] flex-none place-items-center rounded-full bg-lime text-xs font-extrabold text-on-lime">{initials}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                <span className="text-xs text-[var(--footer-text)]">{position}</span>
              </div>
            ))}
          </div>
        </Picture>
      );
    case 'matches':
      return (
        <Picture caption="Matchday 3" label="Example: four fixtures with their times, one live score and one result.">
          <div className="grid gap-2.5">
            {fixtures.map(({ when, home, away, score, live }) => (
              <div key={home} className={`${row} py-3 phone:flex-wrap phone:gap-x-2 phone:gap-y-1`}>
                <span className={`w-[92px] flex-none text-xs phone:w-full ${live ? 'font-bold text-lime' : 'text-[var(--footer-text)]'}`}>{when}</span>
                <span className="min-w-0 flex-1 truncate text-end font-semibold">{home}</span>
                <strong className={`w-16 flex-none rounded-[6px] py-1 text-center ${live ? 'bg-lime text-on-lime' : 'bg-[#2a4533]'}`}>{score}</strong>
                <span className="min-w-0 flex-1 truncate font-semibold">{away}</span>
              </div>
            ))}
          </div>
        </Picture>
      );
    case 'standings':
      return (
        <Picture caption="Winter League table" label="Example: a league table after five matches, led by Atlas FC with 13 points.">
          <div className="grid gap-1.5">
            <div className="flex gap-3 px-3.5 text-2xs font-bold tracking-[0.06em] text-[var(--footer-text)] uppercase">
              <span className="w-6">#</span><span className="flex-1">Team</span><span className="w-10 text-end">P</span><span className="w-12 text-end">Pts</span>
            </div>
            {table.map(([team, played, points], index) => (
              <div key={team} className={row}>
                <span className="w-6 font-extrabold text-lime">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{team}</span>
                <span className="w-10 text-end text-[var(--footer-text)]">{played}</span>
                <strong className="w-12 text-end">{points}</strong>
              </div>
            ))}
          </div>
        </Picture>
      );
  }
}
