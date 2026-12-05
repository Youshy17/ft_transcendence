import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

export function CallToAction({ organize, onUnavailable }: { organize: ActionTarget; onUnavailable: ShowNotice }) {
  return (
    <section className="call-to-action" aria-labelledby="create-title">
      <div className="wrap">
        <h2 id="create-title"><span>Your tournament.</span><span>Your rules.</span></h2>
        <p>Every great competition starts with an idea. Bring your football community together and make it happen.</p>
        <HomeAction action={organize} onUnavailable={onUnavailable} className="button button--lime button--raised">
          Create a tournament <span className="button-arrow" aria-hidden="true">→</span>
        </HomeAction>
      </div>
    </section>
  );
}
