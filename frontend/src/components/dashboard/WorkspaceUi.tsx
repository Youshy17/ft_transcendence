import type { ComponentProps, FormEventHandler, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertCircle, AlertTriangle, ArrowLeft, Check, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router';
import { apiErrorText } from '../../api/errors';
import type { Tone } from './dashboardModel';
import { buttonClass, linkText, ui, type ButtonSize, type ButtonVariant } from './uiClasses';
import '../account/account.css';
import './workspace-pages.css';

/* Shared dashboard building blocks, styled with Tailwind (class lists in uiClasses.ts). */

export function PageIntro({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-[18px] phone:mb-[15px] phone:flex-col phone:flex-wrap phone:items-start phone:gap-[13px]">
      <div>
        {eyebrow && <p className="mb-[5px] text-2xs font-extrabold tracking-[0.1em] text-green uppercase">{eyebrow}</p>}
        <h1 className="text-[clamp(1.625rem,2.7vw,2.125rem)] leading-[1.15] tracking-[-0.04em] wrap-anywhere">{title}</h1>
        {subtitle && <p className="mt-[7px] text-base text-muted [&_[data-tone]]:align-middle">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ back, ...intro }: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <div className="mb-1">
      {back && (
        <Link className="mb-1.5 inline-flex min-h-9 items-center gap-1.5 text-sm font-[650] text-green underline-offset-3 hover:underline" to={back.to}>
          <ArrowLeft size={15} aria-hidden="true" />{back.label}
        </Link>
      )}
      <PageIntro {...intro} />
    </div>
  );
}

export function Panel({ title, icon: Icon, count, actions, children, className = '', id }: {
  title: string;
  icon?: LucideIcon;
  // how many items the panel lists, shown as a small badge after the title
  count?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const titleId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;
  return (
    <section className={`${ui.card} ${ui.panelPadding} ${className}`.trim()} aria-labelledby={titleId}>
      <div className="workspace-panel-heading flex items-center justify-between gap-2.5 border-b border-divider pb-3 [&_svg]:flex-none [&_svg]:text-green">
        <h2 id={titleId} className="flex items-center gap-2 text-base tracking-[-0.02em]">{Icon && <Icon size={18} aria-hidden="true" />}{title}
          {count !== undefined && <span className="min-w-6 rounded-full bg-surface px-2 py-0.5 text-center text-2xs leading-[1.4] font-bold text-ink-soft">{count}</span>}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

// One setting: its title and a short explanation, the setting itself, then its main button in a footer strip.
// Given onSubmit, the whole card is the form, so the footer button can submit it.
export function SettingsCard({ title, description, badge, footer, danger = false, onSubmit, id, children }: {
  title: string;
  description?: ReactNode;
  badge?: ReactNode;
  // a <p> in it goes on the left (a hint or "Saved."), buttons on the right
  footer?: ReactNode;
  danger?: boolean;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  id?: string;
  children?: ReactNode;
}) {
  const titleId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;
  const className = `min-w-0 rounded-card border bg-white shadow-card ${danger ? 'border-danger-line' : 'border-line'}`;
  const content = (
    <>
      <div className="grid gap-4 p-[22px] phone:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h3 id={titleId} className={`text-[1rem] leading-[1.3] tracking-[-0.01em] ${danger ? 'text-danger' : ''}`}>{title}</h3>
            {description && <p className={`text-sm leading-[1.55] text-muted ${linkText}`}>{description}</p>}
          </div>
          {badge}
        </div>
        {children}
      </div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-b-[10px] border-t border-divider bg-hover-soft px-[22px] py-3 text-xs text-muted phone:px-4 [&>p]:mr-auto">
          {footer}
        </div>
      )}
    </>
  );
  return onSubmit
    ? <form className={className} id={id} aria-labelledby={titleId} noValidate onSubmit={onSubmit}>{content}</form>
    : <section className={className} id={id} aria-labelledby={titleId}>{content}</section>;
}

export function EmptyState({ icon: Icon, children, compact = false }: { icon: LucideIcon; children: ReactNode; compact?: boolean }) {
  return (
    <div className={`flex items-center gap-[11px] py-3 text-muted ${compact ? 'min-h-[62px]' : 'min-h-[98px]'}`}>
      <span className="grid size-9 flex-none place-items-center rounded-card bg-surface text-green"><Icon size={20} aria-hidden="true" /></span>
      <div className={`[&_p]:text-xs [&_p]:leading-[1.6] ${linkText}`}>{children}</div>
    </div>
  );
}

const toneColors: Record<Tone, string> = {
  neutral: 'bg-surface text-ink-soft',
  positive: 'bg-selected text-positive',
  warning: 'bg-warning-soft text-warning',
  negative: 'bg-danger-soft text-danger',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex flex-none items-center gap-1 rounded-full px-[9px] py-[3px] text-2xs leading-[1.4] font-bold whitespace-nowrap ${toneColors[tone]}`} data-tone={tone}>
      {children}
    </span>
  );
}

// A message above a page or panel: green when something worked, yellow when it needs attention, red when it failed.
const noticeTones = {
  success: { icon: CheckCircle2, colors: 'border-[#c8dca0] bg-[#f6fbe9] text-positive', iconColor: 'text-green' },
  champion: { icon: CheckCircle2, colors: 'border-lime bg-[linear-gradient(90deg,#eefbc8,#f9fdf0)] text-positive', iconColor: 'text-green' },
  warning: { icon: AlertTriangle, colors: 'border-[#ecd59a] bg-warning-soft text-warning', iconColor: 'text-warning' },
  error: { icon: AlertCircle, colors: 'border-danger-line bg-danger-soft text-danger', iconColor: 'text-danger' },
};

export function Notice({ tone = 'success', icon, children }: { tone?: keyof typeof noticeTones; icon?: LucideIcon; children: ReactNode }) {
  const { icon: toneIcon, colors, iconColor } = noticeTones[tone];
  const Icon = icon ?? toneIcon;
  return (
    <div className={`mb-3.5 flex items-start gap-[11px] rounded-card border px-[17px] py-[13px] shadow-card ${colors}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={20} className={`mt-px flex-none ${iconColor}`} aria-hidden="true" />
      <div className={`min-w-0 flex-1 leading-[1.55] wrap-anywhere ${tone === 'champion' ? 'text-[0.9375rem]' : 'text-sm'}`}>{children}</div>
    </div>
  );
}

// "Saved." next to a button.
export function SuccessText({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold text-green" role="status">
      <Check size={14} strokeWidth={3} aria-hidden="true" />{children}
    </span>
  );
}

// Grey shapes where the content will appear; screen readers hear the text instead.
const bone = 'block rounded-full bg-[#e8ede1] motion-safe:animate-pulse';

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 rounded-[10px] border border-divider bg-white px-3 py-3">
      <div className="grid flex-1 gap-2">
        <span className={`${bone} h-3 w-2/5`} />
        <span className={`${bone} h-2.5 w-3/5`} />
      </div>
      <span className={`${bone} h-5 w-16`} />
    </div>
  );
}

export function LoadingText({ children = 'Loading…', rows = 3 }: { children?: ReactNode; rows?: number }) {
  return (
    <div role="status" className="mt-3 grid gap-2">
      <span className="sr-only">{children}</span>
      <div aria-hidden="true" className="grid gap-2">{Array.from({ length: rows }, (_, index) => <SkeletonRow key={index} />)}</div>
    </div>
  );
}

// A whole page still loading: its header (unless the page shows its own) and two cards.
export function PageSkeleton({ label, header = true }: { label: string; header?: boolean }) {
  const card = (rows: number) => (
    <div className={`${ui.card} ${ui.panelPadding} grid gap-2`}>
      <span className={`${bone} mb-2 h-3.5 w-1/3`} />
      {Array.from({ length: rows }, (_, index) => <SkeletonRow key={index} />)}
    </div>
  );
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="grid gap-4">
        {header && (
          <div className="grid gap-3 pt-1">
            <span className={`${bone} h-2.5 w-24`} />
            <span className={`${bone} h-9 w-72 max-w-full`} />
            <span className={`${bone} h-3.5 w-[420px] max-w-full`} />
          </div>
        )}
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(270px,0.8fr)] items-start gap-3.5 tablet:grid-cols-1">
          {card(3)}
          {card(2)}
        </div>
      </div>
    </div>
  );
}

export function ErrorText({ error, fallback }: { error: unknown; fallback?: string }) {
  if (!error) return null;
  return <p className={ui.error} role="alert">{apiErrorText(error, fallback)}</p>;
}

export function Button({ variant = 'secondary', size, pending = false, children, className = '', ...props }:
  ComponentProps<'button'> & { variant?: ButtonVariant; size?: ButtonSize; pending?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={buttonClass(variant, className, size)}
      disabled={props.disabled || pending}
      aria-busy={pending || undefined}
    >
      {children}
    </button>
  );
}

export function ButtonLink({ variant = 'secondary', className = '', ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link {...props} className={buttonClass(variant, className)} />;
}

export function DetailList({ items }: { items: readonly [string, ReactNode][] }) {
  return (
    <dl className={`mt-2.5 grid gap-0 ${linkText}`}>
      {items.map(([term, value]) => (
        <div key={term} className="flex justify-between gap-3.5 border-b border-divider py-[9px] last:border-b-0">
          <dt className="text-xs text-muted">{term}</dt>
          <dd className="text-end text-xs font-[650] wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
