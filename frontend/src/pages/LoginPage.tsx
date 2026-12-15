import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { AuthSplit } from '../components/account/AuthSplit';
import { apiStatus, describeApiError } from '../api/errors';
import { useSession } from '../session/sessionContext';
import { loginSchema } from './accountSchemas';

function loginError(error: unknown): string {
  if (apiStatus(error) === 401) return 'The email address or password is incorrect.';
  if (apiStatus(error) === 400) return 'Enter your email address and password.';
  return describeApiError(error, 'Log in failed. Please try again.');
}

export default function LoginPage() {
  const { login, notice } = useSession();
  // keeps "where to go after logging in" when switching to the register page
  const location = useLocation();

  const { register, handleSubmit, resetField, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  // On success the session changes and the guest-only route redirects to the account.
  const submit = handleSubmit(async (values) => {
    try {
      await login(values);
    } catch (error) {
      resetField('password');
      setError('root', { message: loginError(error) });
    }
  });

  return (
    <AuthSplit
      photoTitle={<>Back in<br />the <span>game.</span></>}
      photoDescription="Your teams, your competitions and your next challenge. All in one place."
      title="Welcome back."
      introduction="Log in to your account and get back to the game."
    >
      {notice && !errors.root && <p className="account-form-notice" role="status">{notice}</p>}
      <AccountForm actionLabel="Log in" pending={isSubmitting} error={errors.root?.message} onSubmit={submit}>
        <AccountInput
          {...register('email')} id="login-email" label="Email address" type="email" required
          placeholder="you@example.com" autoComplete="username" error={errors.email?.message}
        />
        <AccountInput
          {...register('password')} id="login-password" label="Password" required revealPassword
          placeholder="Enter your password" autoComplete="current-password" error={errors.password?.message}
        />
      </AccountForm>
      <p className="account-alternate">New to PITCH? <Link to="/register" state={location.state}>Create an account</Link></p>
    </AuthSplit>
  );
}
