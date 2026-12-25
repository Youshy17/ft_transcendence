import { useRef, useState } from 'react';
import type { KeyboardEvent, TouchEvent } from 'react';
import { featureSlides } from '../data/features';
import { FeaturePreview } from './FeaturePreview';

// Tabs on the left, a large picture on the right. On tablets and phones the tabs sit above the picture,
// and a swipe on the picture moves to the next feature.
export function FeaturesSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function select(index: number, focusTab = false) {
    const next = (index + featureSlides.length) % featureSlides.length;
    setActiveIndex(next);
    if (focusTab) tabs.current[next]?.focus();
  }

  // the tabs are a column on wide screens and a grid on small ones, so all four arrows work
  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (event.key in moves) select(activeIndex + moves[event.key], true);
    else if (event.key === 'Home') select(0, true);
    else if (event.key === 'End') select(featureSlides.length - 1, true);
    else return;
    event.preventDefault();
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
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) select(activeIndex + (dx < 0 ? 1 : -1));
  }

  return (
    <section className="section bg-sage" id="features" aria-labelledby="features-title" tabIndex={-1}>
      <div className="wrap">
        <div className="section-heading section-heading--center">
          <h2 id="features-title">Everything you need for the game.</h2>
          <p>One platform. From your first fixture to the final whistle.</p>
        </div>
        <div className="grid grid-cols-[minmax(280px,400px)_minmax(0,1fr)] items-start gap-7 tablet:grid-cols-1 tablet:gap-4">
          <div role="tablist" aria-label="Platform features" onKeyDown={handleKeys}
            className="grid gap-2 tablet:grid-cols-4 phone:grid-cols-2">
            {featureSlides.map(({ id, label, summary }, index) => {
              const selected = index === activeIndex;
              return (
                <button
                  type="button"
                  role="tab"
                  key={id}
                  id={`feature-tab-${id}`}
                  aria-controls={`feature-panel-${id}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  ref={(element) => { tabs.current[index] = element; }}
                  onClick={() => select(index)}
                  className={`flex items-start gap-4 rounded-[11px] border px-5 py-[18px] text-start transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none tablet:items-center tablet:gap-2.5 tablet:px-3.5 tablet:py-3 ${
                    selected ? 'border-green bg-white shadow-[0_6px_18px_#17201914]' : 'border-[#d3dccb] bg-[#eef2e8] hover:bg-hover-soft'}`}
                >
                  <span aria-hidden="true" className={`flex-none font-[family-name:var(--heading)] text-[1.375rem] leading-[1.1] font-extrabold ${selected ? 'text-[#3f6a2c]' : 'text-muted'}`}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="grid gap-1">
                    <strong className="text-[1rem] leading-[1.3] text-ink tablet:text-base">{label}</strong>
                    <span className="text-sm leading-[1.5] text-muted tablet:hidden">{summary}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* every panel shares one grid cell, so the tallest sets the height and nothing jumps */}
          <div className="grid touch-pan-y" onTouchStart={startSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => { touchStart.current = null; }}>
            {featureSlides.map(({ id, heading, description, benefits }, index) => {
              const active = index === activeIndex;
              return (
                <div
                  key={id}
                  role="tabpanel"
                  id={`feature-panel-${id}`}
                  aria-labelledby={`feature-tab-${id}`}
                  aria-hidden={!active}
                  inert={!active}
                  tabIndex={active ? 0 : -1}
                  className={`col-start-1 row-start-1 flex min-w-0 flex-col gap-6 rounded-[16px] bg-deep p-[34px] text-white [--focus-ring:var(--lime)] phone:gap-5 phone:p-5 ${
                    active ? 'visible animate-rise motion-reduce:animate-none' : 'invisible'}`}
                >
                  <div>
                    <h3 className="font-[family-name:var(--heading)] text-[2.75rem] leading-none font-extrabold tracking-[-0.01em] uppercase phone:text-[2rem]">
                      {heading[0]}<br />{heading[1]}
                    </h3>
                    <p className="mt-3 max-w-[560px] text-[0.9375rem] leading-[1.65] text-[var(--footer-text)]">{description}</p>
                    <ul className="mt-4 flex list-none flex-wrap gap-1.5" role="list">
                      {benefits.map((benefit) => (
                        <li key={benefit} className="rounded-full bg-[#1f3527] px-2.5 py-1 text-xs font-semibold text-lime">
                          <span aria-hidden="true">✓ </span>{benefit}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-1 flex-col justify-center"><FeaturePreview feature={id} /></div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
