import { Check } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { wizardSteps } from './tournamentWizard';

// The four steps. Steps already reached can be opened again; later ones open once this one is complete.
export function Stepper({ step, reached, onGo }: { step: number; reached: number; onGo: (step: number) => void }) {
  return (
    <nav aria-label="Steps">
      <ol className="m-0 grid list-none grid-cols-4 gap-2 p-0 phone:gap-1.5">
        {wizardSteps.map(({ label }, index) => {
          const n = index + 1;
          const current = n === step;
          const done = n < reached && !current;
          const open = n <= reached;
          const look = current
            ? 'border-green bg-white shadow-card'
            : `${done ? 'bg-hover-soft' : 'bg-white'} border-line ${open ? 'hover:border-green' : ''}`;
          return (
            <li key={label} className="min-w-0">
              <button
                type="button"
                disabled={!open}
                aria-current={current ? 'step' : undefined}
                onClick={() => onGo(n)}
                className={`flex h-full min-h-[58px] w-full items-center gap-2.5 rounded-card border px-3 py-2 text-start transition-colors disabled:cursor-not-allowed phone:min-h-11 phone:justify-center phone:px-0 ${look}`}
              >
                <span aria-hidden="true" className={`grid size-7 flex-none place-items-center rounded-full text-xs font-bold ${
                  current ? 'bg-lime text-on-lime' : done ? 'bg-green text-white' : 'bg-surface text-muted'}`}>
                  {done ? <Check size={14} strokeWidth={3} /> : n}
                </span>
                <span className="grid min-w-0 phone:sr-only">
                  <span className="text-2xs font-semibold text-muted">Step {n} of 4</span>
                  <span className={`text-sm leading-[1.25] font-bold ${open ? 'text-ink' : 'text-muted'}`}>{label}</span>
                  {done && <span className="sr-only">, complete</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// A set of radio cards with one legend, a tip and an error, like the other fields.
export function ChoiceGroup({ id, legend, hint, error, children }: {
  id: string;
  legend: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <fieldset id={id} aria-describedby={described} className="m-0 grid min-w-0 gap-[7px] border-0 p-0">
      <legend className="mb-[7px] p-0 text-base font-semibold">{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5">{children}</div>
      {hint && <p id={`${id}-hint`} className="account-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="account-field-error">{error}</p>}
    </fieldset>
  );
}

export function ChoiceCard({ registration, value, title, copy, icon: Icon }: {
  registration: UseFormRegisterReturn;
  value: string;
  title: string;
  copy: string;
  icon?: LucideIcon;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-[11px] rounded-[11px] border border-line bg-white p-3.5 transition-colors hover:border-[#9fac9c] has-checked:border-green has-checked:bg-selected has-checked:shadow-[0_0_0_1px_var(--color-green)] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-green">
      <input type="radio" value={value} {...registration} className="sr-only" />
      {Icon && (
        <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-surface text-green">
          <Icon size={18} aria-hidden="true" />
        </span>
      )}
      <span className="grid min-w-0 gap-[3px]">
        <strong className="text-base">{title}</strong>
        <span className="text-xs leading-[1.5] text-muted">{copy}</span>
      </span>
    </label>
  );
}

// One row of the review step, with a button back to the step where it is set.
export function ReviewRow({ term, children, onEdit }: { term: string; children: ReactNode; onEdit: () => void }) {
  return (
    <div className="flex items-start gap-3 border-b border-divider py-2.5 last:border-b-0">
      <dt className="w-[130px] flex-none pt-0.5 text-xs text-muted phone:w-[96px]">{term}</dt>
      <dd className="m-0 min-w-0 flex-1 text-sm font-[650] wrap-anywhere">{children}</dd>
      <button type="button" onClick={onEdit}
        className="min-h-8 flex-none rounded-[6px] border-0 bg-transparent px-2 text-xs font-bold text-green hover:bg-hover-soft hover:underline">
        Edit<span className="sr-only"> {term.toLowerCase()}</span>
      </button>
    </div>
  );
}
