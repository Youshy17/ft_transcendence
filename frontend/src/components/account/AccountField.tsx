import { useState } from 'react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type FieldAttributes = {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
};

type FieldDetails = { id: string; label: string; optional?: boolean; hint?: string; error?: string };

export function AccountField({ id, label, optional, hint, error, children }: FieldDetails & {
  children: (attributes: FieldAttributes) => ReactNode;
}) {
  const descriptions = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');

  return (
    <div className="account-field">
      <label htmlFor={id}>{label}{optional && <span> (optional)</span>}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': descriptions || undefined })}
      {hint && <p id={`${id}-hint`} className="account-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="account-field-error">{error}</p>}
    </div>
  );
}

type InputProps = ComponentPropsWithRef<'input'>;

function PasswordInput(props: InputProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="account-password">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="account-password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={props.id}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        <Icon size={16} aria-hidden="true" /> {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}

// `unit` shows a short suffix such as "cm" inside the field; say the unit in the hint too for screen readers.
export function AccountInput({ id, label, optional, hint, error, revealPassword, unit, ...props }:
  InputProps & FieldDetails & { revealPassword?: boolean; unit?: string }) {
  return (
    <AccountField id={id} label={label} optional={optional} hint={hint} error={error}>
      {(attributes) => {
        if (revealPassword) return <PasswordInput {...props} {...attributes} />;
        if (!unit) return <input {...props} {...attributes} />;
        return (
          <div className="account-unit">
            <input {...props} {...attributes} />
            <span aria-hidden="true">{unit}</span>
          </div>
        );
      }}
    </AccountField>
  );
}
