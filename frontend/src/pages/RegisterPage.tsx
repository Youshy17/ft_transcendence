import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { AuthSplit } from '../components/account/AuthSplit';
import { registrationSchema } from './accountSchemas';

export default function RegisterPage() {
  const { register, handleSubmit, resetField, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });

  const submit = handleSubmit(() => {
    resetField('password');
    resetField('confirmPassword');
    setError('root', { message: 'Registration is currently unavailable. Please try again later.' });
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
      <p className="account-alternate">Already have an account? <Link to="/login">Log in</Link></p>
    </AuthSplit>
  );
}
