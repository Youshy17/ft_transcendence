import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Check, UserRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { AccountField, AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { profileSchema } from './accountSchemas';

export default function ProfileOnboardingPage() {
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { avatar: '', firstName: '', lastName: '', username: '', dateOfBirth: '', nationality: '', bio: '' },
  });

  const submit = handleSubmit(() => {
    setError('root', { message: 'Profile setup is currently unavailable. Please try again later.' });
  });

  return (
    <div className="account-onboarding">
      <section className="account-profile-card" aria-labelledby="account-title">
        <ol className="account-steps" aria-label="Account setup progress">
          <li><span className="account-step"><Check size={15} aria-hidden="true" /></span> Account created</li>
          <li aria-current="step">
            <ArrowRight size={14} aria-hidden="true" />
            <span className="account-step account-step--active" aria-hidden="true">2</span> Your profile
          </li>
        </ol>
        <h1 className="account-title" id="account-title">Make it yours.</h1>
        <p className="account-intro">Tell us a little about yourself to complete your PITCH profile.</p>
        <AccountForm actionLabel="Complete profile" pending={isSubmitting} error={errors.root?.message} onSubmit={submit}>
          <div className="account-avatar-row">
            <span className="account-avatar"><UserRound size={30} aria-hidden="true" /></span>
            <AccountInput
              {...register('avatar')} id="profile-avatar" label="Profile picture URL" type="url" optional
              placeholder="https://…" autoComplete="url" error={errors.avatar?.message}
            />
          </div>
          <div className="account-pair">
            <AccountInput
              {...register('firstName')} id="profile-first-name" label="First name" required
              placeholder="First name" autoComplete="given-name" error={errors.firstName?.message}
            />
            <AccountInput
              {...register('lastName')} id="profile-last-name" label="Last name" required
              placeholder="Last name" autoComplete="family-name" error={errors.lastName?.message}
            />
          </div>
          <AccountInput
            {...register('username')} id="profile-username" label="Username" required
            placeholder="Choose your username" autoComplete="username" autoCapitalize="none" spellCheck={false}
            hint="This is how other users will find you." error={errors.username?.message}
          />
          <div className="account-pair">
            <AccountInput
              {...register('dateOfBirth')} id="profile-birth-date" label="Date of birth" type="date" required
              autoComplete="bday" error={errors.dateOfBirth?.message}
            />
            <AccountInput
              {...register('nationality')} id="profile-nationality" label="Nationality" required
              placeholder="Your nationality" error={errors.nationality?.message}
            />
          </div>
          <AccountField id="profile-bio" label="About you" optional error={errors.bio?.message}>
            {(attributes) => (
              <textarea {...register('bio')} {...attributes} rows={3} placeholder="A little about you and your passion for football…" />
            )}
          </AccountField>
        </AccountForm>
      </section>
    </div>
  );
}
