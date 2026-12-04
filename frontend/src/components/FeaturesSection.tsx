import { useRef, useState } from 'react';
import type { KeyboardEvent, TouchEvent } from 'react';
import { featureSlides } from '../data/features';
import { FeaturePreview } from './FeaturePreview';
import './features.css';

function slideNumber(index: number) {
  return `${String(index + 1).padStart(2, '0')} / ${String(featureSlides.length).padStart(2, '0')}`;
}

export function FeaturesSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function moveSlide(direction: -1 | 1, focusTab = false) {
    const next = (activeIndex + direction + featureSlides.length) % featureSlides.length;
    setActiveIndex(next);
    if (focusTab) tabs.current[next]?.focus();
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const atTab = event.target instanceof HTMLElement && event.target.getAttribute('role') === 'tab';

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      moveSlide(event.key === 'ArrowRight' ? 1 : -1, atTab);
    } else if (atTab && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : featureSlides.length - 1;
      setActiveIndex(next);
      tabs.current[next]?.focus();
    }
  }

  function startSwipe(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    touchStart.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function finishSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    const end = event.changedTouches[0];
    if (!start || !end) return;

    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) moveSlide(dx < 0 ? 1 : -1);
  }

  return (
    <section className="section features" id="features" aria-labelledby="features-title" tabIndex={-1}>
      <div className="wrap">
        <div className="section-heading section-heading--center">
          <h2 id="features-title">Everything you need for the game.</h2>
          <p>One platform. From your first fixture to the final whistle.</p>
        </div>
        <div className="feature-slider" onKeyDown={handleKeys} aria-label="Platform feature slides" aria-roledescription="carousel" role="group">
          <div className="feature-tabs" role="tablist" aria-label="Choose a feature">
            {featureSlides.map(({ id, label }, index) => (
              <button
                type="button"
                role="tab"
                key={id}
                id={`feature-tab-${id}`}
                aria-controls={`feature-panel-${id}`}
                aria-selected={activeIndex === index}
                tabIndex={activeIndex === index ? 0 : -1}
                ref={(element) => { tabs.current[index] = element; }}
                onClick={() => setActiveIndex(index)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="feature-stage" onTouchStart={startSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => { touchStart.current = null; }}>
            {featureSlides.map(({ id, heading, description, benefits }, index) => {
              const active = index === activeIndex;
              return (
                <div
                  className="feature-panel"
                  role="tabpanel"
                  id={`feature-panel-${id}`}
                  aria-labelledby={`feature-tab-${id}`}
                  aria-hidden={!active}
                  inert={!active}
                  tabIndex={active ? 0 : -1}
                  key={id}
                >
                  <div className="feature-copy">
                    <span className="feature-number" aria-hidden="true">{slideNumber(index)}</span>
                    <h3>{heading[0]}<br />{heading[1]}</h3>
                    <p>{description}</p>
                    <ul className="feature-benefits" role="list">
                      {benefits.map((benefit) => <li key={benefit}><span aria-hidden="true">✓</span> {benefit}</li>)}
                    </ul>
                  </div>
                  <div className="feature-visual"><FeaturePreview feature={id} /></div>
                </div>
              );
            })}
          </div>
          <div className="feature-controls">
            <span className="feature-count" aria-live="polite">{slideNumber(activeIndex)}</span>
            <div className="feature-dots" role="group" aria-label="Jump to a feature">
              {featureSlides.map(({ id, label }, index) => (
                <button key={id} type="button" aria-label={label} aria-pressed={activeIndex === index} onClick={() => setActiveIndex(index)}>
                  <span aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className="feature-arrows" role="group" aria-label="Browse features">
              <button type="button" aria-label="Previous feature" onClick={() => moveSlide(-1)}>←</button>
              <button type="button" aria-label="Next feature" onClick={() => moveSlide(1)}>→</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
