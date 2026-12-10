import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { AuthSplit } from '../components/account/AuthSplit';
import { loginSchema } from './accountSchemas';

export default function LoginPage() {
  const { register, handleSubmit, resetField, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(() => {
    resetField('password');
    setError('root', { message: 'Log in is currently unavailable. Please try again later.' });
  });

  return (
    <AuthSplit
      photoTitle={<>Back in<br />the <span>game.</span></>}
      photoDescription="Your teams, your competitions and your next challenge. All in one place."
      title="Welcome back."
      introduction="Log in to your account and get back to the game."
    >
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
      <p className="account-alternate">New to PITCH? <Link to="/register">Create an account</Link></p>
    </AuthSplit>
  );
}
