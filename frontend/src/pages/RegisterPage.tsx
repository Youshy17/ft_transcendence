import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { AuthSplit } from '../components/account/AuthSplit';
import { GoogleButton } from '../components/account/GoogleButton';
import { apiErrorCode, apiStatus, describeApiError } from '../api/errors';
import { useSession } from '../session/sessionContext';
import { registrationSchema } from './accountSchemas';

export default function RegisterPage() {
  const session = useSession();
  // keeps "where to go after registering" when switching to the login page
  const location = useLocation();
  const { register, handleSubmit, resetField, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await session.register(values);
    } catch (error) {
      resetField('password');
      resetField('confirmPassword');
      const code = apiErrorCode(error);
      if (apiStatus(error) === 409) setError('email', { message: 'An account with this email address already exists.' });
      else if (code === 'invalid_email') setError('email', { message: 'Enter a valid email address.' });
      else if (code === 'password_too_short') setError('password', { message: 'Use at least 8 characters.' });
      else setError('root', { message: describeApiError(error, 'Registration failed. Please try again.') });
      return;
    }

    // The account exists now; sign in so onboarding can continue. Success redirects to the account.
    try {
      await session.login(values);
    } catch {
      resetField('password');
      resetField('confirmPassword');
      setError('root', { message: 'Your account was created, but signing in failed. Please log in to continue.' });
    }
  });

  return (
    <AuthSplit
      photoTitle={<>Your game.<br /><span>Your story.</span></>}
      photoDescription="Every great football journey begins somewhere. Start yours with PITCH."
      title="Join the game."
      introduction="Create your account to organize competitions, join teams and make every match count."
    >
      <AccountForm actionLabel="Create account" pending={isSubmitting} error={errors.root?.message} onSubmit={submit}>
        <AccountInput
          {...register('email')} id="register-email" label="Email address" type="email" required
          placeholder="you@example.com" autoComplete="email" error={errors.email?.message}
        />
        <AccountInput
          {...register('password')} id="register-password" label="Password" required revealPassword
          placeholder="Create a password" autoComplete="new-password" hint="At least 8 characters." error={errors.password?.message}
        />
        <AccountInput
          {...register('confirmPassword')} id="register-confirm" label="Confirm password" type="password" required
          placeholder="Repeat your password" autoComplete="new-password" error={errors.confirmPassword?.message}
        />
      </AccountForm>
      <GoogleButton />
      <p className="account-alternate">Already have an account? <Link to="/login" state={location.state}>Log in</Link></p>
    </AuthSplit>
  );
}
