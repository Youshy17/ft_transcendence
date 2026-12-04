import type { ReactNode } from 'react';
import type { FeatureId } from '../data/features';

type PreviewCardProps = {
  section: string;
  tag: string;
  title: string;
  description: string;
  children: ReactNode;
};

function PreviewCard({ section, tag, title, description, children }: PreviewCardProps) {
  return (
    <div className="preview-card" aria-label={`${section} example`} role="group">
      <div className="preview-header">
        <span>PITCH. / {section}</span>
        <span className="preview-tag">{tag}</span>
      </div>
      <div className="preview-body">
        <p className="preview-title">{title}</p>
        <p className="preview-description">{description}</p>
        {children}
      </div>
    </div>
  );
}

const teams = [
  { id: 'atlas', initial: 'A', name: 'Atlas FC', players: 11 },
  { id: 'united', initial: 'U', name: 'United FC', players: 14 },
  { id: 'riverside', initial: 'R', name: 'Riverside', players: 13 },
  { id: 'north', initial: 'N', name: 'North Stars', players: 12 },
];

const fixtures = [
  { home: 'Atlas FC', away: 'United FC', status: 'Completed', scoreOrTime: '3 — 1' },
  { home: 'North Stars', away: 'Riverside', status: 'Upcoming', scoreOrTime: '16:30' },
  { home: 'City FC', away: 'Olympic', status: 'Upcoming', scoreOrTime: '18:00' },
];

const standings = [
  { team: 'Atlas FC', goalDifference: '+8', points: 13 },
  { team: 'United FC', goalDifference: '+5', points: 11 },
  { team: 'Riverside', goalDifference: '+2', points: 8 },
  { team: 'North Stars', goalDifference: '-1', points: 6 },
  { team: 'City FC', goalDifference: '-5', points: 4 },
];

export function FeaturePreview({ feature }: { feature: FeatureId }) {
  switch (feature) {
    case 'competitions':
      return (
        <PreviewCard
          section="Create tournament"
          tag="STEP 01"
          title="Competition format"
          description="Choose how your tournament will be played."
        >
          <div className="preview-formats">
            <div className="preview-format">
              <svg viewBox="0 0 120 65" aria-hidden="true">
                <path d="M6 5H30V17H6M6 25H30V37H6M6 45H30V57H6M30 11H45V31H60M30 31H45M30 51H45V31M60 24H88V38H60" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <circle cx="106" cy="31" r="7" fill="#b4d88c" />
              </svg>
              Knockout
            </div>
            <div className="preview-format">
              <svg viewBox="0 0 120 65" aria-hidden="true">
                <g fill="#c9dac0">
                  <rect x="6" y="5" width="108" height="10" rx="2" />
                  <rect x="6" y="20" width="108" height="10" rx="2" />
                  <rect x="6" y="35" width="108" height="10" rx="2" />
                  <rect x="6" y="50" width="108" height="10" rx="2" />
                </g>
                <g fill="#527d43">
                  <rect x="83" y="5" width="31" height="10" rx="2" />
                  <rect x="83" y="20" width="22" height="10" rx="2" />
                  <rect x="83" y="35" width="16" height="10" rx="2" />
                </g>
              </svg>
              League
            </div>
          </div>
          <div className="preview-continue" aria-hidden="true">Continue →</div>
        </PreviewCard>
      );
    case 'teams':
      return (
        <PreviewCard section="Teams" tag="CHAMPIONS CUP" title="Participating teams" description="Example team management view">
          <ul className="preview-list" role="list">
            {teams.map(({ id, initial, name, players }) => (
              <li className="preview-team" key={id}>
                <span className="preview-crest" data-team={id} aria-hidden="true">{initial}</span>
                <span>{name}</span><span className="preview-player-count">{players} players</span>
              </li>
            ))}
          </ul>
        </PreviewCard>
      );
    case 'matches':
      return (
        <PreviewCard section="Fixtures" tag="MATCHDAY 03" title="Match schedule" description="Champions Cup · Example fixtures">
          <ul className="preview-list" role="list">
            {fixtures.map(({ home, away, status, scoreOrTime }) => (
              <li className="preview-fixture" key={home}>
                <span className="preview-fixture-status">{status}</span>
                <div className="preview-match-row"><span>{home}</span><span className="preview-score">{scoreOrTime}</span><span>{away}</span></div>
              </li>
            ))}
          </ul>
        </PreviewCard>
      );
    case 'standings':
      return (
        <PreviewCard section="Standings" tag="WINTER LEAGUE" title="League table" description="Matchday 05 · Sample data">
          <table className="preview-standings">
            <caption className="visually-hidden">Sample Winter League standings after five matches</caption>
            <thead>
              <tr><th scope="col">#</th><th scope="col">Team</th><th scope="col">MP</th><th scope="col">GD</th><th scope="col">PTS</th></tr>
            </thead>
            <tbody>
              {standings.map(({ team, goalDifference, points }, position) => (
                <tr key={team}><td>{position + 1}</td><th scope="row">{team}</th><td>5</td><td>{goalDifference}</td><td>{points}</td></tr>
              ))}
            </tbody>
          </table>
        </PreviewCard>
      );
  }
}
