import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { IdCard, MonitorSmartphone, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMyProfile } from '../../api/accountQueries';
import { apiErrorMessages, apiErrorText, apiStatus } from '../../api/errors';
import {
  AVATAR_MAX_BYTES, AVATAR_TYPES, avatarSrc, isDefaultAvatar, useDeleteMe, useRemoveAvatar, useUpdateMe, useUploadAvatar,
} from '../../api/userQueries';
import type { UserProfile } from '../../api/userTypes';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import { NationalityField } from '../../components/account/CountryPicker';
import { confirmAction, formatDate, initialsFor } from '../../components/dashboard/dashboardModel';
import { Button, ButtonLink, DetailList, ErrorText, Notice, PageHeader, PageSkeleton, SettingsCard, SuccessText } from '../../components/dashboard/WorkspaceUi';
import { CREATE_PATH } from '../../components/dashboard/workspaceNav';
import { ui } from '../../components/dashboard/uiClasses';
import { useSession } from '../../session/sessionContext';
import { profileUpdateSchema } from '../accountSchemas';
import { DevicesSection, SecuritySection } from './SecurityPanels';

function ProfileForm({ profile }: { profile: UserProfile }) {
  const update = useUpdateMe();
  const { register, control, handleSubmit, setError, reset, formState: { errors, isSubmitting, isDirty } } = useForm({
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
    <SettingsCard
      title="Profile"
      description="What other players see on your public page."
      onSubmit={submit}
      footer={(
        <>
          {update.isSuccess && !isDirty && <p><SuccessText>Saved.</SuccessText></p>}
          <Button type="submit" variant="primary" pending={isSubmitting} disabled={!isDirty}>Save changes</Button>
        </>
      )}
    >
      <div className="account-pair">
        <AccountInput {...register('firstName')} id="settings-first-name" label="First name" required autoComplete="given-name" error={errors.firstName?.message} />
        <AccountInput {...register('lastName')} id="settings-last-name" label="Last name" required autoComplete="family-name" error={errors.lastName?.message} />
      </div>
      <AccountInput {...register('username')} id="settings-username" label="Username" required autoCapitalize="none" spellCheck={false}
        hint="This is how other users find you." error={errors.username?.message} />
      <div className="account-pair">
        <AccountInput {...register('dateOfBirth')} id="settings-birth" label="Date of birth" type="date" required error={errors.dateOfBirth?.message} />
        <Controller name="nationality" control={control}
          render={({ field }) => <NationalityField id="settings-nationality" field={field} error={errors.nationality?.message} />} />
      </div>
      <AccountField id="settings-bio" label="About you" optional error={errors.bio?.message}>
        {(attributes) => <textarea {...register('bio')} {...attributes} rows={3} />}
      </AccountField>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </SettingsCard>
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
    <SettingsCard title="Profile picture" description="Shown on your profile, in your teams and next to your name for friends.">
      <div className="flex flex-wrap items-center gap-4">
        <span className="workspace-profile-avatar workspace-profile-avatar--large" aria-hidden="true">
          {picture ? <img src={picture} alt="" /> : initialsFor(name)}
        </span>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept={AVATAR_TYPES.join(',')} className="visually-hidden" id="settings-avatar-file"
            onChange={(event) => choose(event.target.files?.[0])} />
          <Button variant="primary" pending={upload.isPending} disabled={busy} onClick={() => input.current?.click()}>
            {uploaded ? 'Change picture' : 'Upload a picture'}
          </Button>
          {uploaded && <Button variant="ghost" pending={remove.isPending} disabled={busy} onClick={clear}>Remove</Button>}
        </div>
      </div>
      <p className="text-xs text-muted">PNG, JPEG or WebP, up to 2 MB.</p>
      {problem && <p className={ui.error} role="alert">{problem}</p>}
      {upload.isSuccess && <p><SuccessText>Picture updated.</SuccessText></p>}
      <ErrorText error={upload.error} fallback="The picture could not be uploaded." />
      <ErrorText error={remove.error} fallback="The picture could not be removed." />
    </SettingsCard>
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
    <SettingsCard
      title="Delete profile"
      danger
      description="Your profile is hidden from other players and you are logged out. Your login stays: you can create a new profile the next time you log in."
      footer={<Button variant="danger" pending={remove.isPending} onClick={run}>Delete my profile</Button>}
    >
      <ErrorText error={remove.error} />
    </SettingsCard>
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

type SectionId = 'profile' | 'account' | 'security' | 'devices' | 'danger';

const sections: readonly { id: SectionId; label: string; icon: LucideIcon; description: string }[] = [
  { id: 'profile', label: 'Profile', icon: UserRound, description: 'Your picture and what other players see about you.' },
  { id: 'account', label: 'Account', icon: IdCard, description: 'Your email address and your role on PITCH.' },
  { id: 'security', label: 'Security', icon: ShieldCheck, description: 'How you log in and keep your account safe.' },
  { id: 'devices', label: 'Devices', icon: MonitorSmartphone, description: 'Where your account is logged in.' },
  { id: 'danger', label: 'Danger zone', icon: Trash2, description: 'Changes that are hard to undo.' },
];

// The section menu: a column next to the cards, chips above them on phones.
function SectionMenu({ current }: { current: SectionId }) {
  return (
    <nav aria-label="Settings sections" className="sticky top-6 grid w-[210px] flex-none gap-1 phone:static phone:flex phone:w-auto phone:flex-wrap phone:gap-1.5">
      {sections.map(({ id, label, icon: Icon }) => {
        const active = id === current;
        const colors = active
          ? 'bg-selected font-[750] text-positive phone:border-[#cfe0a4]'
          : `bg-transparent font-semibold hover:bg-[#f4f6ef] phone:bg-white ${id === 'danger' ? 'text-danger' : 'text-[#3f4941] hover:text-ink'}`;
        return (
          <Link
            key={id}
            to={{ search: `?section=${id}` }}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-2.5 rounded-[9px] px-3 text-sm no-underline transition-colors focus-visible:outline-offset-[-3px] phone:flex-none phone:rounded-full phone:border phone:border-line phone:px-3.5 ${colors}`}
          >
            <Icon size={17} className={`flex-none ${id === 'danger' ? 'text-danger' : 'text-green'}`} aria-hidden="true" />{label}
          </Link>
        );
      })}
    </nav>
  );
}

function AccountSection({ user, roles }: { user: UserProfile; roles: readonly string[] }) {
  const role = roleLabel(roles);
  return (
    <SettingsCard
      title="Account details"
      description="Your email address cannot be changed yet."
      footer={role === 'Player' ? (
        <>
          <p>Want to run your own tournaments?</p>
          <ButtonLink to={CREATE_PATH}>How to become an organizer</ButtonLink>
        </>
      ) : undefined}
    >
      <DetailList items={[
        ['Email', user.email],
        ['Role', role],
        ['Member since', formatDate(user.createdAt)],
      ]} />
    </SettingsCard>
  );
}

export default function SettingsPage() {
  const profile = useMyProfile();
  const { auth } = useSession();
  const [params] = useSearchParams();
  const googleError = params.get('googleError');
  // a failed Google link comes back here: show it with the Google card
  const asked = params.get('section') ?? (googleError ? 'security' : 'profile');
  const section = sections.find(({ id }) => id === asked) ?? sections[0];

  if (profile.data?.status !== 'ready') return <PageSkeleton label="Loading your settings…" />;
  const user = profile.data.profile;

  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" subtitle="Your public profile, your account and how you log in." />
      {googleError && <Notice tone="error">{googleLinkError(googleError)}</Notice>}
      <div className="flex items-start gap-7 phone:flex-col phone:items-stretch phone:gap-4">
        <SectionMenu current={section.id} />
        <div className="grid max-w-[760px] min-w-0 flex-1 gap-4">
          <div>
            <h2 className="text-[1.125rem] tracking-[-0.02em]">{section.label}</h2>
            <p className="mt-1 text-sm text-muted">{section.description}</p>
          </div>
          {section.id === 'profile' && <><AvatarPanel profile={user} /><ProfileForm profile={user} /></>}
          {section.id === 'account' && <AccountSection user={user} roles={auth.status === 'authenticated' ? auth.identity.roles : []} />}
          {section.id === 'security' && <SecuritySection />}
          {section.id === 'devices' && <DevicesSection />}
          {section.id === 'danger' && <DeleteProfile />}
        </div>
      </div>
    </>
  );
}
