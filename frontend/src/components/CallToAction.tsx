import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

type CallToActionProps = { join: ActionTarget; organize: ActionTarget; canOrganize: boolean; onUnavailable: ShowNotice };

export function CallToAction({ join, organize, canOrganize, onUnavailable }: CallToActionProps) {
  return (
    <section className="call-to-action" aria-labelledby="create-title">
      <div className="wrap">
        <h2 id="create-title"><span>Your team.</span><span>Your game.</span></h2>
        <p>Join a tournament with your team, or build a new team and invite your friends to play.</p>
        <HomeAction action={join} onUnavailable={onUnavailable} className="button button--lime button--raised">
          Find a tournament <span className="button-arrow" aria-hidden="true">→</span>
        </HomeAction>
        <p className="call-to-action-note">
          Want to run your own tournament?{' '}
          <HomeAction action={organize} onUnavailable={onUnavailable} className="call-to-action-link">
            {canOrganize ? 'Create one' : 'Become an organizer'}
          </HomeAction>
        </p>
      </div>
    </section>
  );
}
