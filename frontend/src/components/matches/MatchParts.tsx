import { useState } from 'react';
import type { Side } from './matchModel';
import './matches.css';

const SHIELD = 'M16 1L30 5V18C30 26 23 31 16 34C9 31 2 26 2 18V5Z';

// A logo uploaded to competition-service (/api/competitions/images/<id>), one picked on this device and not sent yet
// (blob:), or an older web address.
const LOGO_ADDRESS = /^(\/api\/competitions\/images\/|blob:|https?:\/\/)/i;

// The team's logo, or a shield with its color and initial.
export function Crest({ team, letter = false }: { team: Side; letter?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (team.logoUrl && LOGO_ADDRESS.test(team.logoUrl) && broken !== team.logoUrl) {
    return <img className="match-crest" src={team.logoUrl} alt="" referrerPolicy="no-referrer" onError={() => setBroken(team.logoUrl)} />;
  }
  return (
    <svg className="match-crest" viewBox="0 0 32 35" aria-hidden="true">
      <path d={SHIELD} fill={team.color} className="match-crest-shield" />
      <path d="M16 1L30 5V18C30 26 23 31 16 34Z" opacity="0.16" />
      {letter && <text x="16" y="22" textAnchor="middle">{[...team.name.trim()][0]?.toLocaleUpperCase()}</text>}
    </svg>
  );
}

// Flips when the number changes while the page is open, not when it first appears.
export function Score({ value }: { value: number }) {
  const [seen, setSeen] = useState({ value, changed: false });
  if (seen.value !== value) setSeen({ value, changed: true });
  return <span key={value} className={seen.changed ? 'match-score-flip' : undefined}>{value}</span>;
}

export function PitchLines() {
  return (
    <svg className="match-pitch-lines" viewBox="0 0 1280 470" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d="M640 0V470M0 70H170V400H0M0 150H64V320H0M1280 70H1110V400H1280M1280 150H1216V320H1280" />
      <circle cx="640" cy="235" r="130" />
      <path d="M170 170A80 80 0 0 1 170 300M1110 170A80 80 0 0 0 1110 300" />
    </svg>
  );
}

export function LiveTag({ children }: { children: string }) {
  return <span className="match-live-tag"><span className="match-live-dot" aria-hidden="true" />{children}</span>;
}
