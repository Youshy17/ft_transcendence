import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { Tab } from './tabState';

// A row of tabs under a page's header, like the big score sites: one part of the page at a time.
export function PageTabs<T extends string>({ tabs, active, onSelect, label, idPrefix }: {
  tabs: readonly Tab<T>[];
  active: T;
  onSelect: (id: T) => void;
  label: string;
  idPrefix: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const move = (event: KeyboardEvent) => {
    const index = tabs.findIndex((tab) => tab.id === active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    onSelect(tab.id);
    list.current?.querySelector<HTMLElement>(`#${idPrefix}-tab-${tab.id}`)?.focus();
  };
  return (
    <div className="page-tabs">
      <div className="wrap page-tabs-inner" role="tablist" aria-label={label} ref={list} onKeyDown={move}>
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" id={`${idPrefix}-tab-${tab.id}`} aria-controls={`${idPrefix}-panel`}
            aria-selected={tab.id === active} tabIndex={tab.id === active ? 0 : -1} onClick={() => onSelect(tab.id)}>
            {tab.label}{tab.count !== undefined && <span className="page-tab-count">{tab.count}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TabPanel({ idPrefix, active, children, className = '' }: { idPrefix: string; active: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel`} aria-labelledby={`${idPrefix}-tab-${active}`} className={className}>
      {children}
    </div>
  );
}
