import heroPhoto from '../assets/v9/hero.webp';
import heroPhoto1440 from '../assets/v9/hero-1440.webp';
import heroPhoto960 from '../assets/v9/hero-960.webp';
import type { ActionTarget, ShowNotice } from '../homeNavigation';
import { HomeAction } from './HomeAction';

type HeroSectionProps = { join: ActionTarget; onUnavailable: ShowNotice };

export function HeroSection({ join, onUnavailable }: HeroSectionProps) {
  return (
    <section className="hero" aria-labelledby="home-title">
      {/* 16:9 photo in three widths: phones load the small one, wide screens get it sharp */}
      <img
        className="hero-photo"
        src={heroPhoto}
        srcSet={`${heroPhoto960} 960w, ${heroPhoto1440} 1440w, ${heroPhoto} 1920w`}
        sizes="100vw"
        width={1920}
        height={1081}
        alt=""
        fetchPriority="high"
      />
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
