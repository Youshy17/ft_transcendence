import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { apiErrorText } from '../../api/errors';
import type { Tone } from './dashboardModel';
import '../account/account.css';
import './workspace-pages.css';

export function PageHeader({ eyebrow, title, subtitle, back, actions }: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <div className="workspace-page-header">
      {back && (
        <Link className="workspace-back" to={back.to}><ArrowLeft size={15} aria-hidden="true" />{back.label}</Link>
      )}
      <div className="workspace-intro">
        <div>
          {eyebrow && <p className="workspace-eyebrow">{eyebrow}</p>}
          <h1>{title}</h1>
          {subtitle && <p className="workspace-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="workspace-header-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Panel({ title, icon: Icon, actions, children, className = '', id }: {
  title: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const titleId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;
  return (
    <section className={`workspace-card workspace-panel ${className}`.trim()} aria-labelledby={titleId}>
      <div className="workspace-panel-heading workspace-panel-heading--split">
        <h2 id={titleId}>{Icon && <Icon size={18} aria-hidden="true" />}{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, children, compact = false }: { icon: LucideIcon; children: ReactNode; compact?: boolean }) {
  return (
    <div className={`workspace-empty-state${compact ? ' workspace-empty-state--compact' : ''}`}>
      <span className="workspace-empty-icon"><Icon size={20} aria-hidden="true" /></span>
      <div className="workspace-empty-copy">{children}</div>
    </div>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className="workspace-badge" data-tone={tone}>{children}</span>;
}

export function LoadingText({ children = 'Loading…' }: { children?: ReactNode }) {
  return <p className="workspace-panel-copy" role="status">{children}</p>;
}

export function ErrorText({ error, fallback }: { error: unknown; fallback?: string }) {
  if (!error) return null;
  return <p className="workspace-error" role="alert">{apiErrorText(error, fallback)}</p>;
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({ variant = 'secondary', pending = false, children, className = '', ...props }:
  ComponentProps<'button'> & { variant?: ButtonVariant; pending?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`workspace-button workspace-button--${variant} ${className}`.trim()}
      disabled={props.disabled || pending}
      aria-busy={pending || undefined}
    >
      {children}
    </button>
  );
}

export function ButtonLink({ variant = 'secondary', className = '', ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link {...props} className={`workspace-button workspace-button--${variant} ${className}`.trim()} />;
}

export function DetailList({ items }: { items: readonly [string, ReactNode][] }) {
  return (
    <dl className="workspace-details">
      {items.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
