import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import type { AuthUser, TwoFactorChallenge } from '../../api/authTypes';
import { apiErrorCode, apiErrorText, apiStatus } from '../../api/errors';
import { useAccountSecurity, useSecurityActions } from '../../api/securityQueries';
import { codeProblem, RESEND_SECONDS } from '../../api/twoFactor';
import { AccountInput } from '../../components/account/AccountField';
import { GoogleLogo } from '../../components/account/GoogleButton';
import { useGoogle } from '../../components/account/useGoogle';
import { confirmAction } from '../../components/dashboard/dashboardModel';
import { Badge, Button, ErrorText, LoadingText, SettingsCard, SuccessText } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';
import { useCountdown } from '../../components/useCountdown';
import { useSession } from '../../session/sessionContext';
import { passwordSchema, twoFactorSchema } from '../accountSchemas';

// The code sent by email, before 2FA is turned on or off.
function CodeForm({ enabled, challenge, sending, onSendAgain, onEnded, onDone, onCancel }: {
  enabled: boolean;
  challenge: TwoFactorChallenge;
  sending: boolean;
  onSendAgain: () => Promise<boolean>;
  onEnded: (message: string) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { confirmTwoFactor } = useSecurityActions();
  const [wait, startWait] = useCountdown(RESEND_SECONDS);
  const { register, handleSubmit, resetField, setError, clearErrors, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(twoFactorSchema),
    defaultValues: { code: '' },
  });

  const submit = handleSubmit(async ({ code }) => {
    try {
      await confirmTwoFactor(enabled ? 'disable' : 'enable', challenge.challengeId, code);
      onDone();
    } catch (error) {
      resetField('code');
      const problem = codeProblem(error);
      if ('code' in problem) setError('code', { message: problem.code }, { shouldFocus: true });
      else if ('ended' in problem) onEnded(`${problem.ended} Start again to get a new one.`);
      else setError('root', { message: problem.form });
    }
  });

  const sendAgain = async () => {
    clearErrors();
    if (await onSendAgain()) startWait(RESEND_SECONDS);
  };

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      <p className={ui.panelText} role="status">We sent a 6-digit code to {challenge.emailHint}. It works for 10 minutes.</p>
      <AccountInput {...register('code')} id="settings-two-factor-code" label="Code" type="text" required autoFocus className="account-code"
        inputMode="numeric" autoComplete="one-time-code" placeholder="123456" error={errors.code?.message} />
      <div className={ui.buttonRow}>
        <Button type="submit" variant={enabled ? 'danger' : 'primary'} pending={isSubmitting}>{enabled ? 'Turn off' : 'Turn on'}</Button>
        <Button pending={sending} disabled={wait > 0 || isSubmitting} onClick={() => void sendAgain()}>
          {wait > 0 ? `New code in ${wait} s` : 'Send a new code'}
        </Button>
        <Button variant="ghost" disabled={isSubmitting} onClick={onCancel}>Cancel</Button>
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

function TwoFactorPanel({ account }: { account: AuthUser }) {
  const { startTwoFactor, reload } = useSecurityActions();
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const enabled = account.twoFactorEnabled;

  const send = async () => {
    setSending(true);
    setProblem(null);
    setDone(false);
    try {
      setChallenge(await startTwoFactor(enabled ? 'disable' : 'enable'));
      return true;
    } catch (error) {
      if (apiStatus(error) === 409) {
        // already changed in another tab
        setChallenge(null);
        void reload();
      } else {
        setProblem(apiStatus(error) === 503
          ? 'The code could not be sent by email right now. Please try again later.'
          : apiErrorText(error, 'The code could not be sent. Please try again.'));
      }
      return false;
    } finally {
      setSending(false);
    }
  };

  return (
    <SettingsCard
      title="Two-factor authentication"
      badge={<Badge tone={enabled ? 'positive' : 'neutral'}>{enabled ? 'On' : 'Off'}</Badge>}
      description={enabled
        ? `Each time you log in, we send a code to ${account.email}. Keep access to that mailbox.`
        : `Protect your account even if someone learns your password: each time you log in, we send a code to ${account.email}.`}
      footer={challenge ? undefined : (
        <>
          {done && <p><SuccessText>Two-factor authentication is now {enabled ? 'on' : 'off'}.</SuccessText></p>}
          <Button variant={enabled ? 'danger' : 'primary'} pending={sending} onClick={() => void send()}>
            {sending ? 'Sending a code…' : enabled ? 'Turn off' : 'Turn on'}
          </Button>
        </>
      )}
    >
      {challenge && (
        <CodeForm
          enabled={enabled}
          challenge={challenge}
          sending={sending}
          onSendAgain={send}
          onEnded={(message) => { setChallenge(null); setProblem(message); }}
          onDone={() => { setChallenge(null); setProblem(null); setDone(true); }}
          onCancel={() => { setChallenge(null); setProblem(null); }}
        />
      )}
      {problem && <p className={ui.error} role="alert">{problem}</p>}
    </SettingsCard>
  );
}

function PasswordPanel({ account }: { account: AuthUser }) {
  const { changePassword, reload } = useSecurityActions();
  const [saved, setSaved] = useState(false);
  const { hasPassword } = account;
  const { register, handleSubmit, reset, resetField, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(passwordSchema(hasPassword)),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const submit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setSaved(false);
    try {
      await changePassword(hasPassword ? currentPassword : undefined, newPassword);
      reset();
      setSaved(true);
    } catch (error) {
      const code = apiErrorCode(error);
      if (code === 'invalid_credentials') {
        resetField('currentPassword');
        setError('currentPassword', { message: 'This is not your current password.' }, { shouldFocus: true });
      } else if (code === 'current_password_required') {
        // a password was set in another tab: show the field
        void reload();
        setError('root', { message: 'This account already has a password. Enter it to choose a new one.' });
      } else setError('root', { message: apiErrorText(error, 'Your password could not be saved.') });
    }
  });

  return (
    <SettingsCard
      title={hasPassword ? 'Password' : 'Set a password'}
      id="settings-password"
      description={hasPassword ? 'Changing it logs you out on your other devices.' : 'You log in with Google. With a password you can also log in with your email address.'}
      onSubmit={submit}
      footer={(
        <>
          {saved && <p><SuccessText>Password saved.</SuccessText></p>}
          <Button type="submit" variant="primary" pending={isSubmitting}>{hasPassword ? 'Change password' : 'Set password'}</Button>
        </>
      )}
    >
      {/* lets password managers save the new password for the right account */}
      <input type="text" name="username" autoComplete="username" value={account.email} readOnly hidden />
      {hasPassword && (
        <AccountInput {...register('currentPassword')} id="settings-current-password" label="Current password" required revealPassword
          autoComplete="current-password" error={errors.currentPassword?.message} />
      )}
      <div className="account-pair">
        <AccountInput {...register('newPassword')} id="settings-new-password" label="New password" required revealPassword
          autoComplete="new-password" hint="At least 8 characters." error={errors.newPassword?.message} />
        <AccountInput {...register('confirmPassword')} id="settings-confirm-password" label="Confirm new password" type="password" required
          autoComplete="new-password" error={errors.confirmPassword?.message} />
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </SettingsCard>
  );
}

function GooglePanel({ account }: { account: AuthUser }) {
  const google = useGoogle({ returnTo: '/account/settings?section=security', link: true });
  return (
    <SettingsCard
      title="Google"
      badge={<Badge tone={account.googleLinked ? 'positive' : 'neutral'}>{account.googleLinked ? 'Linked' : 'Not linked'}</Badge>}
      description={account.googleLinked
        ? 'You can log in with your Google account.'
        : `Link Google to log in without your password. It must be the Google account of ${account.email}.`}
      footer={account.googleLinked ? undefined : (
        <Button pending={google.pending} onClick={google.start}><GoogleLogo />{google.pending ? 'Opening Google…' : 'Link Google'}</Button>
      )}
    >
      {google.error && <p className={ui.error} role="alert">{google.error}</p>}
    </SettingsCard>
  );
}

// Settings › Devices.
export function DevicesSection() {
  const { logoutEverywhere } = useSecurityActions();
  const { logout } = useSession();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const run = async () => {
    if (!confirmAction('Log out on every device, this one included?')) return;
    setPending(true);
    setError(null);
    try {
      await logoutEverywhere();
      navigate('/', { replace: true });
      await logout();
    } catch (reason) {
      setError(reason);
      setPending(false);
    }
  };

  return (
    <SettingsCard
      title="Log out everywhere"
      description="Did you leave your account open on another computer or phone? Log out on every device, this one included. Other devices can take up to 15 minutes."
      footer={<Button pending={pending} onClick={() => void run()}>Log out everywhere</Button>}
    >
      <ErrorText error={error} fallback="You could not be logged out everywhere. Please try again." />
    </SettingsCard>
  );
}

// Settings › Security: how you log in.
export function SecuritySection() {
  const account = useAccountSecurity();
  if (!account.data) {
    return (
      <SettingsCard title="Security">
        {account.isError ? <ErrorText error={account.error} fallback="Your security settings could not be loaded." /> : <LoadingText>Loading your security settings…</LoadingText>}
      </SettingsCard>
    );
  }
  return (
    <>
      <TwoFactorPanel account={account.data} />
      <PasswordPanel account={account.data} />
      <GooglePanel account={account.data} />
    </>
  );
}
