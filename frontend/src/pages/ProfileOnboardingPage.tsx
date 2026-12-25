import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Check, UserRound } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { AccountField, AccountInput } from '../components/account/AccountField';
import { AccountForm } from '../components/account/AccountForm';
import { NationalityField } from '../components/account/CountryPicker';
import { useCreateProfile, useRefreshProfile } from '../api/accountQueries';
import { apiErrorMessages, apiStatus, describeApiError } from '../api/errors';
import { profileSchema } from './accountSchemas';

export default function ProfileOnboardingPage() {
  const createProfile = useCreateProfile();
  const refreshProfile = useRefreshProfile();
  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { firstName: '', lastName: '', username: '', dateOfBirth: '', nationality: '', bio: '' },
  });

  // On success the profile is cached and the onboarding guard opens the dashboard.
  const submit = handleSubmit(async (values) => {
    try {
      await createProfile.mutateAsync(values);
    } catch (error) {
      const status = apiStatus(error);
      const messages = apiErrorMessages(error);
      if (status === 409 && messages.some((message) => /username/i.test(message))) {
        setError('username', { message: 'This username is already taken. Choose another one.' });
      } else if (status === 409) {
        // The profile already exists (for example, created in another tab): reload it.
        await refreshProfile();
      } else if (status === 403) {
        setError('root', { message: 'Your account was disabled by an administrator.' });
      } else if (status === 400) {
        setError('root', { message: messages.length ? `Check your details: ${messages.join(' ')}` : 'Check your details and try again.' });
      } else {
        setError('root', { message: describeApiError(error, 'Your profile could not be saved. Please try again.') });
      }
    }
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
            <p className="account-avatar-note">You can add a profile picture in Settings once your profile is ready.</p>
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
            <Controller name="nationality" control={control}
              render={({ field }) => <NationalityField id="profile-nationality" field={field} error={errors.nationality?.message} />} />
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
