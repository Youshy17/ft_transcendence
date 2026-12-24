import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent } from 'react';
import { useMenuFocus } from '../dashboard/useMenuFocus';

export type FilterOption = { id: string; label: string };

// One filter of the bar: a button that shows the current choice and opens a short list.
// The first option means "no filter". Arrow keys move in the list, Escape closes it.
export function FilterMenu({ name, options, value, onChoose }: {
  name: string;
  options: readonly FilterOption[];
  value: string;
  onChoose: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const listId = useId();
  const close = useCallback(() => setOpen(false), []);
  useMenuFocus(open, menu, trigger, close);
  // start on the current choice rather than the first one
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [open]);

  const current = options.find((option) => option.id === value) ?? options[0];
  const active = current.id !== options[0].id;

  const toggle = () => {
    // open toward the side with room, so the list stays on screen
    const box = trigger.current?.getBoundingClientRect();
    setAlignRight(Boolean(box && box.left + 220 > document.documentElement.clientWidth - 12));
    setOpen(!open);
  };

  const choose = (id: string) => {
    onChoose(id);
    setOpen(false);
    trigger.current?.focus();
  };

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const at = items.findIndex((item) => item === document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  // Tab out of the list closes it. (Safari gives no relatedTarget on a click: clicks outside are handled by useMenuFocus.)
  const leave = (event: FocusEvent<HTMLDivElement>) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  };

  return (
    <div className="relative flex-auto" onBlur={leave}>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={toggle}
        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-[8px] border px-3.5 text-base font-semibold whitespace-nowrap transition-colors ${
          active ? 'border-lime bg-lime text-on-lime' : 'border-[#3a5543] bg-deep text-white hover:border-[#6b8a74]'}`}
      >
        <span><span className="opacity-75">{name}:</span> {current.label}</span>
        <ChevronDown size={16} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          ref={menu}
          id={listId}
          role="group"
          aria-label={name}
          onKeyDown={moveFocus}
          className={`absolute top-[calc(100%+6px)] z-20 grid w-max min-w-full rounded-[9px] border border-line bg-white p-1.5 text-ink shadow-[0_12px_30px_#17201926] [--focus-ring:var(--green)] ${
            alignRight ? 'right-0' : 'left-0'}`}
        >
          {options.map((option) => {
            const chosen = option.id === current.id;
            return (
              <button key={option.id} type="button" aria-pressed={chosen} onClick={() => choose(option.id)}
                className={`flex min-h-10 min-w-[190px] items-center justify-between gap-3 rounded-[6px] border-0 bg-transparent px-2.5 text-start text-base hover:bg-hover-soft focus-visible:outline-offset-[-2px] ${
                  chosen ? 'font-bold' : 'font-medium'}`}>
                {option.label}
                {chosen && <Check size={16} className="text-green" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
