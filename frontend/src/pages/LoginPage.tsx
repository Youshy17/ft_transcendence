import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { AuthSplit } from '../components/account/AuthSplit';
import { GoogleButton } from '../components/account/GoogleButton';
import { signInReturnPath } from '../components/returnPath';
import { useCountdown } from '../components/useCountdown';
import { apiErrorCode, apiErrorDetail, apiStatus, describeApiError, retryAfter } from '../api/errors';
import { useSession } from '../session/sessionContext';
import { loginSchema } from './accountSchemas';
import type { TwoFactorState } from './TwoFactorPage';

const DISABLED = 'This account is disabled. Contact a PITCH administrator.';
const GOOGLE_FAILED = 'Google sign-in did not work. Please try again.';

// auth-service sends a Google log-in that failed back to /login?error=<code>.
const googleErrors: Partial<Record<string, string>> = {
  oauth_email_unverified: 'Google has not verified this email address. Verify it with Google, or log in with a password.',
  oauth_link_required: 'An account with this email address already exists. Log in with your password, then link Google in Settings.',
  account_disabled: DISABLED,
  dependency_unavailable: 'Google sign-in is not available right now. Please use your email address and password.',
};

function loginError(error: unknown): string {
  if (apiStatus(error) === 401) return 'The email address or password is incorrect.';
  if (apiStatus(error) === 429) return 'Too many attempts. Please wait a moment before you try again.';
  if (apiErrorCode(error) === 'account_disabled') return DISABLED;
  if (apiStatus(error) === 400) return 'Enter your email address and password.';
  return describeApiError(error, 'Log in failed. Please try again.');
}

export default function LoginPage() {
  const { login, notice } = useSession();
  // keeps "where to go after logging in" when switching to the register page
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [wait, startWait] = useCountdown();

  const { register, handleSubmit, resetField, setError, formState: { errors, isSubmitting, submitCount } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const googleError = params.get('error');
  // until the form is used instead
  const firstError = googleError && submitCount === 0 ? googleErrors[googleError] ?? GOOGLE_FAILED : undefined;

  // On success the session changes and the guest-only route redirects to the account.
  const submit = handleSubmit(async (values) => {
    try {
      const challenge = await login(values);
      if (challenge) {
        const state: TwoFactorState = { from: signInReturnPath(location), emailHint: challenge.emailHint };
        navigate(`/login/2fa?${new URLSearchParams({ challengeId: challenge.challengeId })}`, { state });
      }
    } catch (error) {
      // the account exists but its email is not confirmed: auth-service sent a new code
      const challengeId = apiErrorDetail(error, 'challengeId');
      if (apiErrorCode(error) === 'email_not_verified' && typeof challengeId === 'string') {
        const emailHint = apiErrorDetail(error, 'emailHint');
        const state: TwoFactorState = { from: signInReturnPath(location), emailHint: typeof emailHint === 'string' ? emailHint : undefined, unconfirmed: true };
        navigate(`/register/verify?${new URLSearchParams({ challengeId })}`, { state });
        return;
      }
      resetField('password');
      setError('root', { message: loginError(error) });
      startWait(retryAfter(error) ?? 0);
    }
  });

  return (
    <AuthSplit
      photoTitle={<>Back in<br />the <span>game.</span></>}
      photoDescription="Your teams, your competitions and your next challenge. All in one place."
      title="Welcome back."
      introduction="Log in to your account and get back to the game."
    >
      {notice && !errors.root && !firstError && <p className="account-form-notice" role="status">{notice}</p>}
      <AccountForm actionLabel="Log in" pending={isSubmitting} wait={wait} error={errors.root?.message ?? firstError} onSubmit={submit}>
        <AccountInput
          {...register('email')} id="login-email" label="Email address" type="email" required
          placeholder="you@example.com" autoComplete="username" error={errors.email?.message}
        />
        <AccountInput
          {...register('password')} id="login-password" label="Password" required revealPassword
          placeholder="Enter your password" autoComplete="current-password" error={errors.password?.message}
        />
      </AccountForm>
      <GoogleButton />
      <p className="account-alternate">New to PITCH? <Link to="/register" state={location.state}>Create an account</Link></p>
    </AuthSplit>
  );
}
