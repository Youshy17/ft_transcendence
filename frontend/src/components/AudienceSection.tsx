import fansPhoto from '../assets/v9/fans.webp';
import organizersPhoto from '../assets/v9/organizers.webp';
import playersPhoto from '../assets/v9/players.webp';
import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

type AudiencePanel = { title: string; description: string; photo: string; label: string; href?: string };

const organizers: AudiencePanel = {
  title: 'For organizers.',
  description: 'Run your own competitions on PITCH. Ask an administrator for the organizer role to get started.',
  photo: organizersPhoto,
  label: 'Organize an event',
};

const audiences: readonly AudiencePanel[] = [
  {
    title: 'For players.',
    description: 'Find your next competition, play with your team and follow your progress.',
    photo: playersPhoto,
    label: 'Find a tournament',
    href: '/tournaments',
  },
  {
    title: 'For fans.',
    description: 'Stay close to the action. Explore fixtures, scores and tournament standings.',
    photo: fansPhoto,
    label: 'Follow the game',
    href: '/matches',
  },
];

type AudiencePanelProps = { panel: AudiencePanel; action: ActionTarget; onUnavailable: ShowNotice };

function AudiencePanel({ panel, action, onUnavailable }: AudiencePanelProps) {
  return (
    <article className="audience-panel">
      <img src={panel.photo} alt="" loading="lazy" decoding="async" />
      <div className="audience-panel-copy">
        <h3>{panel.title}</h3>
        <p>{panel.description}</p>
        <HomeAction action={action} onUnavailable={onUnavailable} className="editorial-link">
          {panel.label} <span aria-hidden="true">↗</span>
        </HomeAction>
      </div>
    </article>
  );
}

export function AudienceSection({ organize, onUnavailable }: { organize: ActionTarget; onUnavailable: ShowNotice }) {
  return (
    <section className="section audience" aria-labelledby="audience-title">
      <div className="wrap">
        <div className="section-heading section-heading--center">
          <h2 id="audience-title">Football is for everyone.</h2>
          <p>On the pitch, behind the scenes or in the stands. Find your place in the game.</p>
        </div>
        <div className="audience-grid">
          <AudiencePanel panel={organizers} action={organize} onUnavailable={onUnavailable} />
          {audiences.map((panel) => (
            <AudiencePanel key={panel.title} panel={panel} action={{ href: panel.href ?? '/tournaments' }} onUnavailable={onUnavailable} />
          ))}
        </div>
      </div>
    </section>
  );
}
