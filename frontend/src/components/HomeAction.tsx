import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { ActionTarget, ShowNotice } from '../homeNavigation';

type HomeActionProps = {
  action: ActionTarget;
  onUnavailable: ShowNotice;
  onActivate?: () => void;
  className?: string;
  label?: string;
  children: ReactNode;
};

export function HomeAction({ action, onUnavailable, onActivate, className, label, children }: HomeActionProps) {
  if ('href' in action) {
    if (action.href.startsWith('/') && !action.href.startsWith('//')) {
      return <Link className={className} to={action.href} onClick={onActivate} aria-label={label}>{children}</Link>;
    }
    return <a className={className} href={action.href} onClick={onActivate} aria-label={label}>{children}</a>;
  }

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      onClick={() => {
        onActivate?.();
        onUnavailable(action.message);
      }}
    >
      {children}
    </button>
  );
}
