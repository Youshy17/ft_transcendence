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

// The masked email address comes from the previous page. Google log-ins arrive without it.
// unconfirmed: a log-in to an account whose email is not confirmed yet (auth-service sent a new code).
export type TwoFactorState = SignInState & { emailHint?: string; unconfirmed?: boolean };

export type CodePurpose = 'login' | 'verify_email';

// What changes between the two kinds of emailed code.
const purposes = {
  login: {
    resendPath: '/api/auth/login/2fa/resend',
    photoTitle: <>One more<br /><span>touch.</span></>,
    photoDescription: 'A second check keeps your account yours, even if someone learns your password.',
    title: 'Check your email.',
    action: 'Log in',
    expired: 'This log-in has expired. Log in again to get a new code.',
  },
  verify_email: {
    resendPath: '/api/auth/register/resend-code',
    photoTitle: <>Almost<br /><span>there.</span></>,
    photoDescription: 'One code from your inbox and your account is ready.',
    title: 'Confirm your email.',
    action: 'Confirm email',
    expired: 'This code has expired. Log in to get a new one.',
  },
} as const;

// The code sent by email: the second step of a password or Google log-in (/login/2fa), or the confirmation of a
// new account's email (/register/verify). The challenge is in the address, because auth-service redirects Google log-ins here.
export default function TwoFactorPage({ purpose = 'login' }: { purpose?: CodePurpose }) {
  const { verifyTwoFactor, verifyEmail } = useSession();
  const text = purposes[purpose];
  const location = useLocation();
  const [params] = useSearchParams();
  const challengeId = params.get('challengeId');
  const state = location.state as TwoFactorState | null;
  const emailHint = state?.emailHint;
  const back: SignInState = { from: signInReturnPath(location) };
  const sentTo = emailHint ?? 'your email address';
  const introduction = purpose === 'login'
    ? `We sent a 6-digit code to ${sentTo}. It works for 10 minutes.`
    : state?.unconfirmed
      ? `Your email address is not confirmed yet. We sent a new 6-digit code to ${sentTo}. It works for 10 minutes.`
      : `We sent a 6-digit code to ${sentTo}. Enter it to finish creating your account. It works for 10 minutes.`;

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
      await (purpose === 'login' ? verifyTwoFactor : verifyEmail)(challengeId, code);
    } catch (error) {
      resetField('code');
      const problem = codeProblem(error);
      if (apiStatus(error) === 403) setEnded(DISABLED);
      else if ('code' in problem) setError('code', { message: problem.code }, { shouldFocus: true });
      else if ('ended' in problem) setEnded(`${problem.ended} Log in ${purpose === 'login' ? 'again ' : ''}to get a new one.`);
      else setError('root', { message: problem.form });
    }
  });

  const sendAgain = async () => {
    clearErrors();
    setResend({ pending: true });
    try {
      await requestJson(text.resendPath, { method: 'POST', body: { challengeId } });
      setResend({ notice: 'We sent you a new code. The previous one no longer works.' });
      startWait(RESEND_SECONDS);
    } catch (error) {
      setResend({});
      if (apiStatus(error) === 410 || apiStatus(error) === 400) setEnded(text.expired);
      else if (apiStatus(error) === 429) startWait(retryAfter(error) ?? RESEND_SECONDS);
      else {
        setResend({ error: 'The new code could not be sent. Please ask for another one in a minute.' });
        startWait(RESEND_SECONDS);
      }
    }
  };

  return (
    <AuthSplit
      photoTitle={text.photoTitle}
      photoDescription={text.photoDescription}
      title={text.title}
      introduction={introduction}
    >
      {ended ? (
        <>
          <p className="account-form-error" role="alert">{ended}</p>
          <Link className="button button--solid account-submit account-restart" to="/login" state={back} replace>Back to log in</Link>
        </>
      ) : (
        <>
          {resend.notice && <p className="account-form-notice" role="status">{resend.notice}</p>}
          <AccountForm actionLabel={text.action} pending={isSubmitting} error={errors.root?.message ?? resend.error} onSubmit={submit}>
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
