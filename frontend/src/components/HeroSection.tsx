import heroPhoto from '../assets/bg.webp';
import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

type HeroSectionProps = { join: ActionTarget; onUnavailable: ShowNotice };

export function HeroSection({ join, onUnavailable }: HeroSectionProps) {
  return (
    <section className="hero" aria-labelledby="home-title">
      <img className="hero-photo" src={heroPhoto} alt="" fetchPriority="high" />
      <div className="wrap hero-inner">
        <h1 id="home-title">The game<br />starts <span>here.</span></h1>
        <p>Discover football competitions, join one with your team or build a new team with your friends.</p>
        <div className="hero-actions">
          <a className="button button--lime" href="#tournaments">
            Explore tournaments <span className="button-arrow" aria-hidden="true">→</span>
          </a>
          <HomeAction action={join} onUnavailable={onUnavailable} className="button button--outline">
            Join or build a team <span className="button-arrow" aria-hidden="true">↗</span>
          </HomeAction>
        </div>
      </div>
    </section>
  );
}
