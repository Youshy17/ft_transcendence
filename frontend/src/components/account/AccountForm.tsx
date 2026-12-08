import type { ComponentProps, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

type AccountFormProps = {
  actionLabel: string;
  pending: boolean;
  error?: string;
  onSubmit: ComponentProps<'form'>['onSubmit'];
  children: ReactNode;
};

export function AccountForm({ actionLabel, pending, error, onSubmit, children }: AccountFormProps) {
  return (
    <form className="account-form" method="post" noValidate onSubmit={onSubmit} aria-busy={pending}>
      {children}
      <button type="submit" className="button button--solid account-submit" disabled={pending}>
        {pending ? 'Checking…' : actionLabel}
        {!pending && <ArrowRight className="button-arrow" size={16} aria-hidden="true" />}
      </button>
      {error && <p className="account-form-error" role="alert">{error}</p>}
    </form>
  );
}
