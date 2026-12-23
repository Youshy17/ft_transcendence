import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { Camera, IdCard, Trash2, UserRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { useMyProfile } from '../../api/accountQueries';
import { apiErrorMessages, apiErrorText, apiStatus } from '../../api/errors';
import {
  AVATAR_MAX_BYTES, AVATAR_TYPES, avatarSrc, isDefaultAvatar, useDeleteMe, useRemoveAvatar, useUpdateMe, useUploadAvatar,
} from '../../api/userQueries';
import type { UserProfile } from '../../api/userTypes';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import { confirmAction, formatDate, initialsFor } from '../../components/dashboard/dashboardModel';
import { Button, DetailList, ErrorText, LoadingText, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { ui } from '../../components/dashboard/uiClasses';
import { useSession } from '../../session/sessionContext';
import { profileUpdateSchema } from '../accountSchemas';
import { ConnectionPanels, LoginSecurityPanels } from './SecurityPanels';

function ProfileForm({ profile }: { profile: UserProfile }) {
  const update = useUpdateMe();
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      username: profile.username,
      dateOfBirth: profile.dateOfBirth.slice(0, 10),
      nationality: profile.nationality,
      bio: profile.bio ?? '',
    },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync(values);
      reset({
        firstName: saved.firstName, lastName: saved.lastName, username: saved.username, dateOfBirth: saved.dateOfBirth.slice(0, 10),
        nationality: saved.nationality, bio: saved.bio ?? '',
      });
    } catch (error) {
      if (apiStatus(error) === 409 && apiErrorMessages(error).some((m) => /username/i.test(m))) {
        setError('username', { message: 'This username is already taken. Choose another one.' });
      } else {
        setError('root', { message: apiErrorText(error, 'Your profile could not be saved.') });
      }
    }
  });

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      <div className="account-pair">
        <AccountInput {...register('firstName')} id="settings-first-name" label="First name" required autoComplete="given-name" error={errors.firstName?.message} />
        <AccountInput {...register('lastName')} id="settings-last-name" label="Last name" required autoComplete="family-name" error={errors.lastName?.message} />
      </div>
      <AccountInput {...register('username')} id="settings-username" label="Username" required autoCapitalize="none" spellCheck={false}
        hint="This is how other users find you." error={errors.username?.message} />
      <div className="account-pair">
        <AccountInput {...register('dateOfBirth')} id="settings-birth" label="Date of birth" type="date" required error={errors.dateOfBirth?.message} />
        <AccountInput {...register('nationality')} id="settings-nationality" label="Nationality" required error={errors.nationality?.message} />
      </div>
      <AccountField id="settings-bio" label="About you" optional error={errors.bio?.message}>
        {(attributes) => <textarea {...register('bio')} {...attributes} rows={3} />}
      </AccountField>
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={isSubmitting} disabled={!isDirty}>Save changes</Button>
        {update.isSuccess && !isDirty && <span className="workspace-muted-label" role="status">Saved.</span>}
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

// png, jpeg or webp up to 2 MB. Checked here first so the user gets a clear message without a round trip.
function AvatarPanel({ profile }: { profile: UserProfile }) {
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const picture = avatarSrc(profile.avatarUrl);
  const uploaded = !isDefaultAvatar(profile.avatarUrl);
  const name = `${profile.firstName} ${profile.lastName}`.trim() || profile.username;
  const busy = upload.isPending || remove.isPending;

  const choose = (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) return setProblem('Choose a PNG, JPEG or WebP picture.');
    if (file.size > AVATAR_MAX_BYTES) return setProblem('The picture can be at most 2 MB.');
    setProblem(null);
    remove.reset();
    upload.mutate(file);
  };

  const clear = () => {
    if (!confirmAction('Remove your profile picture?')) return;
    upload.reset();
    remove.mutate();
  };

  return (
    <Panel title="Profile picture" icon={Camera}>
      <div className="workspace-avatar-editor">
        <span className="workspace-profile-avatar workspace-profile-avatar--large" aria-hidden="true">
          {picture ? <img src={picture} alt="" /> : initialsFor(name)}
        </span>
        <div className="workspace-avatar-actions">
          <input ref={input} type="file" accept={AVATAR_TYPES.join(',')} className="visually-hidden" id="settings-avatar-file"
            onChange={(event) => choose(event.target.files?.[0])} />
          <Button variant="primary" pending={upload.isPending} disabled={busy} onClick={() => input.current?.click()}>
            {uploaded ? 'Change picture' : 'Upload a picture'}
          </Button>
          {uploaded && <Button variant="ghost" pending={remove.isPending} disabled={busy} onClick={clear}>Remove</Button>}
        </div>
      </div>
      <p className={ui.panelText}>PNG, JPEG or WebP, up to 2 MB. Other players see it on your profile and in your teams.</p>
      {problem && <p className={ui.error} role="alert">{problem}</p>}
      {upload.isSuccess && <p className="workspace-muted-label" role="status">Picture updated.</p>}
      <ErrorText error={upload.error} fallback="The picture could not be uploaded." />
      <ErrorText error={remove.error} fallback="The picture could not be removed." />
    </Panel>
  );
}

function DeleteProfile() {
  const remove = useDeleteMe();
  const { logout } = useSession();
  const navigate = useNavigate();

  const run = () => {
    if (!confirmAction('Delete your PITCH profile? Your login stays, and you can create a new profile the next time you log in.')) return;
    remove.mutate(undefined, {
      onSuccess: () => {
        navigate('/', { replace: true });
        void logout();
      },
    });
  };

  return (
    <Panel title="Delete profile" icon={Trash2}>
      <p className={ui.panelText}>Your profile is hidden from other players and you are logged out.</p>
      <Button variant="danger" pending={remove.isPending} onClick={run}>Delete my profile</Button>
      <ErrorText error={remove.error} />
    </Panel>
  );
}

function roleLabel(roles: readonly string[]): string {
  if (roles.includes('admin')) return 'Administrator';
  if (roles.includes('organizer')) return 'Organizer';
  return 'Player';
}

// auth-service codes when linking Google did not work
function googleLinkError(code: string): string {
  if (code === 'dependency_unavailable') return 'Google is not available right now. Please try again later.';
  if (code === 'oauth_email_unverified') return 'Google has not verified this email address. Verify it with Google, then try again.';
  if (code === 'oauth_link_required') return 'Google could not be linked. Please try again.';
  return 'Google was not linked. Choose the Google account that uses the same email address as your PITCH account.';
}

export default function SettingsPage() {
  const profile = useMyProfile();
  const { auth } = useSession();
  const [params] = useSearchParams();
  const googleError = params.get('googleError');

  if (profile.data?.status !== 'ready') return <LoadingText>Loading your settings…</LoadingText>;
  const user = profile.data.profile;

  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" subtitle="Your public profile, your account and how you log in." />
      {googleError && <p className={`${ui.card} workspace-notice`} role="alert">{googleLinkError(googleError)}</p>}
      <div className="workspace-content-grid">
        <div className="workspace-left-stack">
          <Panel title="Profile" icon={UserRound}><ProfileForm profile={user} /></Panel>
          <LoginSecurityPanels />
        </div>
        <div className="workspace-right-stack">
          <AvatarPanel profile={user} />
          <Panel title="Account" icon={IdCard}>
            <DetailList items={[
              ['Email', user.email],
              ['Role', roleLabel(auth.status === 'authenticated' ? auth.identity.roles : [])],
              ['Member since', formatDate(user.createdAt)],
            ]} />
            <p className={ui.panelText}>Your email address cannot be changed yet.</p>
          </Panel>
          <ConnectionPanels />
          <DeleteProfile />
        </div>
      </div>
    </>
  );
}
