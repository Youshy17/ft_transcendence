import heroPhoto from '../assets/bg.webp';
import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

type HeroSectionProps = { organize: ActionTarget; onUnavailable: ShowNotice };

export function HeroSection({ organize, onUnavailable }: HeroSectionProps) {
  return (
    <section className="hero" aria-labelledby="home-title">
      <img className="hero-photo" src={heroPhoto} alt="" fetchPriority="high" />
      <div className="wrap hero-inner">
        <h1 id="home-title">The game<br />starts <span>here.</span></h1>
        <p>Discover football competitions, bring your team together and organize unforgettable tournaments.</p>
        <div className="hero-actions">
          <a className="button button--lime" href="#tournaments">
            Explore tournaments <span className="button-arrow" aria-hidden="true">→</span>
          </a>
          <HomeAction action={organize} onUnavailable={onUnavailable} className="button button--outline">
            Organize a tournament <span className="button-arrow" aria-hidden="true">↗</span>
          </HomeAction>
        </div>
      </div>
    </section>
  );
}
