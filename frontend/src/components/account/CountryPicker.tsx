import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { countries, countryFor, searchCountries } from '../../data/countries';
import type { Country } from '../../data/countries';
import { AccountField } from './AccountField';

type PickerProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  name?: string;
  // react-hook-form's field.ref, to focus the box on an error
  inputRef?: (element: HTMLInputElement | null) => void;
  placeholder?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
};

// A text box with a list of nations under it (the WAI-ARIA combobox pattern, list autocomplete). The value is what the
// box holds: a name from the list once one is picked.
export function CountryPicker({ id, value, onChange, onBlur, name, inputRef, placeholder = 'Type to search', ...aria }: PickerProps) {
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const [open, setOpen] = useState(false);
  // null while not typing: the whole list shows, with the current choice in view
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLInputElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const matches: readonly Country[] = query === null ? countries : searchCountries(query);

  useEffect(() => {
    if (open) list.current?.querySelector(`#${CSS.escape(optionId(active))}`)?.scrollIntoView({ block: 'nearest' });
  });

  const show = () => {
    const chosen = countries.findIndex((country) => country.name === value);
    setQuery(null);
    setActive(Math.max(0, chosen));
    setOpen(true);
  };
  const pick = (country: Country) => {
    onChange(country.name);
    setQuery(null);
    setOpen(false);
  };
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return show();
      setActive((index) => Math.min(matches.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && open) {
      // picks instead of sending the form
      event.preventDefault();
      if (matches[active]) pick(matches[active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    }
  };
  // Leaving the box after typing a name exactly ("moroccan", "uk") picks it.
  const leave = () => {
    setOpen(false);
    setQuery(null);
    const exact = countryFor(value);
    if (exact && exact.name !== value) onChange(exact.name);
    onBlur?.();
  };

  return (
    <div className="relative">
      <input
        {...aria}
        ref={(element) => { box.current = element; inputRef?.(element); }}
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[active] ? optionId(active) : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        className="w-full !pr-[76px]"
        onChange={(event) => { onChange(event.target.value); setQuery(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={keys}
        onBlur={leave}
        onClick={() => { if (!open) show(); }}
      />
      <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
        {value && (
          <button type="button" aria-label="Clear the nationality" onMouseDown={(event) => event.preventDefault()}
            onClick={() => { onChange(''); setQuery(''); setActive(0); setOpen(true); box.current?.focus(); }}
            className="grid size-8 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-surface hover:text-ink">
            <X size={16} aria-hidden="true" />
          </button>
        )}
        <button type="button" tabIndex={-1} aria-label="Show every nation" onMouseDown={(event) => event.preventDefault()}
          onClick={() => { if (open) setOpen(false); else { show(); box.current?.focus(); } }}
          className="grid size-8 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-surface hover:text-ink">
          <ChevronDown size={18} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <span className="visually-hidden" aria-live="polite">
        {open && query !== null ? (matches.length === 0 ? 'No nation found' : `${matches.length} ${matches.length === 1 ? 'nation' : 'nations'} found`) : ''}
      </span>
      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-[12px] border border-border bg-white shadow-[0_14px_34px_#17201924]">
          {matches.length === 0 ? (
            <p className="px-4 py-3.5 text-sm text-muted">No nation matches “{query}”. Try its name in English or the nationality, like “Dutch”.</p>
          ) : (
            <ul ref={list} id={listId} role="listbox" aria-label="Nations" className="m-0 max-h-[272px] list-none overflow-y-auto p-1.5">
              {matches.map((country, index) => {
                const chosen = country.name === value;
                return (
                  <li key={country.code} id={optionId(index)} role="option" aria-selected={chosen}
                    onMouseDown={(event) => event.preventDefault()} onMouseMove={() => setActive(index)} onClick={() => pick(country)}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[8px] px-3 text-sm ${index === active ? 'bg-selected' : ''}`}>
                    <span className="min-w-0 flex-1">
                      <span className={`block ${chosen ? 'font-bold text-green' : 'font-semibold text-ink'}`}>{country.name}</span>
                      <span className="block text-xs text-muted">{country.demonym}</span>
                    </span>
                    {chosen && <Check size={16} aria-hidden="true" className="flex-none text-green" />}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// The nationality question of the profile forms, for react-hook-form's Controller.
export function NationalityField({ id, field, error }: {
  id: string;
  field: { value: string; onChange: (value: string) => void; onBlur: () => void; name: string; ref: (element: HTMLInputElement | null) => void };
  error?: string;
}) {
  return (
    <AccountField id={id} label="Nationality" error={error}>
      {(attributes) => (
        <CountryPicker {...attributes} value={field.value ?? ''} onChange={field.onChange} onBlur={field.onBlur}
          name={field.name} inputRef={field.ref} placeholder="Search your country" />
      )}
    </AccountField>
  );
}
