import type { ComponentProps, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

type AccountFormProps = {
  actionLabel: string;
  pending: boolean;
  error?: string;
  // seconds before the form can be sent again (too many attempts)
  wait?: number;
  onSubmit: ComponentProps<'form'>['onSubmit'];
  children: ReactNode;
};

export function AccountForm({ actionLabel, pending, error, wait = 0, onSubmit, children }: AccountFormProps) {
  return (
    <form className="account-form" method="post" noValidate onSubmit={onSubmit} aria-busy={pending}>
      {children}
      <button type="submit" className="button button--solid account-submit" disabled={pending || wait > 0}>
        {pending ? 'Checking…' : wait > 0 ? `Try again in ${wait} s` : actionLabel}
        {!pending && wait === 0 && <ArrowRight className="button-arrow" size={16} aria-hidden="true" />}
      </button>
      {error && <p className="account-form-error" role="alert">{error}</p>}
    </form>
  );
}
