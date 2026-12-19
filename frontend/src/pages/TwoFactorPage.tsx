import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import { apiStatus, retryAfter } from '../api/errors';
import { requestJson } from '../api/request';
import { codeProblem, RESEND_SECONDS } from '../api/twoFactor';
import { AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { AuthSplit } from '../components/account/AuthSplit';
import { signInReturnPath } from '../components/returnPath';
import type { SignInState } from '../components/returnPath';
import { useCountdown } from '../components/useCountdown';
import { useSession } from '../session/sessionContext';
import { twoFactorSchema } from './accountSchemas';

const DISABLED = 'This account is disabled. Contact a PITCH administrator.';

// LoginPage passes the masked email address. Google log-ins arrive without it.
export type TwoFactorState = SignInState & { emailHint?: string };

// Second step of a password or Google log-in: the code sent by email. The challenge is in the address,
// because auth-service redirects Google log-ins here.
export default function TwoFactorPage() {
  const { verifyTwoFactor } = useSession();
  const location = useLocation();
  const [params] = useSearchParams();
  const challengeId = params.get('challengeId');
  const emailHint = (location.state as TwoFactorState | null)?.emailHint;
  const back: SignInState = { from: signInReturnPath(location) };

  // set when this challenge cannot be used any more
  const [ended, setEnded] = useState<string | null>(null);
  const [resend, setResend] = useState<{ pending?: boolean; notice?: string; error?: string }>({});
  const [wait, startWait] = useCountdown(RESEND_SECONDS);
  const { register, handleSubmit, resetField, setError, clearErrors, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(twoFactorSchema),
    defaultValues: { code: '' },
  });

  if (!challengeId) return <Navigate to="/login" replace />;

  // On success the session changes and the guest-only route redirects to the account.
  const submit = handleSubmit(async ({ code }) => {
    setResend({});
    try {
      await verifyTwoFactor(challengeId, code);
    } catch (error) {
      resetField('code');
      const problem = codeProblem(error);
      if (apiStatus(error) === 403) setEnded(DISABLED);
      else if ('code' in problem) setError('code', { message: problem.code }, { shouldFocus: true });
      else if ('ended' in problem) setEnded(`${problem.ended} Log in again to get a new one.`);
      else setError('root', { message: problem.form });
    }
  });

  const sendAgain = async () => {
    clearErrors();
    setResend({ pending: true });
    try {
      await requestJson('/api/auth/login/2fa/resend', { method: 'POST', body: { challengeId } });
      setResend({ notice: 'We sent you a new code. The previous one no longer works.' });
      startWait(RESEND_SECONDS);
    } catch (error) {
      setResend({});
      if (apiStatus(error) === 410 || apiStatus(error) === 400) setEnded('This log-in has expired. Log in again to get a new code.');
      else if (apiStatus(error) === 429) startWait(retryAfter(error) ?? RESEND_SECONDS);
      else {
        setResend({ error: 'The new code could not be sent. Please ask for another one in a minute.' });
        startWait(RESEND_SECONDS);
      }
    }
  };

  return (
    <AuthSplit
      photoTitle={<>One more<br /><span>touch.</span></>}
      photoDescription="A second check keeps your account yours, even if someone learns your password."
      title="Check your email."
      introduction={`We sent a 6-digit code to ${emailHint ?? 'your email address'}. It works for 10 minutes.`}
    >
      {ended ? (
        <>
          <p className="account-form-error" role="alert">{ended}</p>
          <Link className="button button--solid account-submit account-restart" to="/login" state={back} replace>Back to log in</Link>
        </>
      ) : (
        <>
          {resend.notice && <p className="account-form-notice" role="status">{resend.notice}</p>}
          <AccountForm actionLabel="Log in" pending={isSubmitting} error={errors.root?.message ?? resend.error} onSubmit={submit}>
            <AccountInput
              {...register('code')} id="two-factor-code" label="Code" type="text" required autoFocus className="account-code"
              inputMode="numeric" autoComplete="one-time-code" placeholder="123456" error={errors.code?.message}
            />
          </AccountForm>
          <div className="account-alternate">
            No code? Look in your spam folder, or{' '}
            <button type="button" className="account-link-button" disabled={wait > 0 || resend.pending} onClick={() => void sendAgain()}>
              {resend.pending ? 'sending…' : wait > 0 ? `send a new one in ${wait} s` : 'send a new one'}
            </button>
          </div>
          <p className="account-alternate"><Link to="/login" state={back} replace>Use another account</Link></p>
        </>
      )}
    </AuthSplit>
  );
}
