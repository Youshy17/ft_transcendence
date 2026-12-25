import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Clock3, LifeBuoy, ShieldCheck, Trophy, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useMyProfile } from '../../api/accountQueries';
import { apiErrorCode, apiErrorText } from '../../api/errors';
import { MOTIVATION_MAX, MOTIVATION_MIN, useMyOrganizerRequest, useSendOrganizerRequest } from '../../api/organizerRequests';
import type { OrganizerRequest } from '../../api/organizerRequests';
import { useCanOrganize } from '../../api/queryHelpers';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import { InfoBand } from '../../components/info/InfoLayout';
import { useSession } from '../../session/sessionContext';
import '../../components/account/account.css';

const requestSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(100, 'Use 100 characters or fewer.'),
  email: z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.').max(255, 'Use 255 characters or fewer.'),
  motivation: z.string().trim()
    .min(MOTIVATION_MIN, `Tell us a little more: at least ${MOTIVATION_MIN} characters.`)
    .max(MOTIVATION_MAX, `Keep it under ${MOTIVATION_MAX} characters.`),
  fair: z.boolean().refine((value) => value, 'Please agree to run your tournaments fairly.'),
});
type RequestValues = z.input<typeof requestSchema>;

const day = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`info-card info-form !gap-4 !p-6 phone:!p-5 ${className}`} aria-labelledby="request-title">{children}</section>;
}

function CardTitle({ children }: { children: ReactNode }) {
  return <h2 id="request-title" className="info-heading !mb-0 !text-[1.75rem]">{children}</h2>;
}

function RequestForm({ defaults, open, declined }: { defaults: RequestValues; open: boolean; declined?: OrganizerRequest }) {
  const send = useSendOrganizerRequest();
  const { register, control, handleSubmit, formState: { errors } } = useForm<RequestValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: defaults,
  });
  const motivation = useWatch({ control, name: 'motivation' }) ?? '';
  const length = motivation.trim().length;
  // the promise to play fair stays here: only the letter goes to the admins
  const submit = handleSubmit(({ fullName, email, motivation: letter }) => send.mutate({ fullName, email, motivation: letter }));
  const code = apiErrorCode(send.error);
  const failure = code === 'request_pending' ? 'You already have a request waiting for an answer.'
    : code === 'already_organizer' ? 'You are already an organizer. Log out and back in to see it.'
      : send.error ? apiErrorText(send.error, 'Your request could not be sent. Please try again.') : null;

  return (
    <Card>
      <div className="grid gap-1.5">
        <CardTitle>Become an organizer</CardTitle>
        <p className="text-ink-soft">Organizers create tournaments on PITCH and run them: they accept the teams, set the dates and record every match. Tell an admin why you’d like to.</p>
      </div>
      {!open && (
        <p className="flex items-start gap-2.5 rounded-[10px] bg-warning-soft px-3.5 py-3 text-sm text-warning" role="status">
          <Clock3 size={18} aria-hidden="true" className="mt-px flex-none" />
          <span><strong>Requests open soon.</strong> This form starts working as soon as the request service is ready. Until then, you can prepare your letter.</span>
        </p>
      )}
      {declined && (
        <p className="flex items-start gap-2.5 rounded-[10px] bg-surface px-3.5 py-3 text-sm text-ink-soft">
          <XCircle size={18} aria-hidden="true" className="mt-px flex-none text-danger" />
          <span>Your request of {day(declined.createdAt)} was declined. You can send a new one, with more about your plans.</span>
        </p>
      )}
      <form className="grid gap-4" noValidate onSubmit={submit} aria-label="Organizer request">
        <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
          <AccountInput {...register('fullName')} id="request-name" label="Full name" autoComplete="name" error={errors.fullName?.message} />
          <AccountInput {...register('email')} id="request-email" label="Email" type="email" autoComplete="email"
            hint="Where the admin can reply." error={errors.email?.message} />
        </div>
        <AccountField id="request-motivation" label="Motivation letter" error={errors.motivation?.message}>
          {(attributes) => (
            <div className="grid gap-2">
              <div id="request-motivation-tips" className="rounded-[10px] bg-surface px-3.5 py-2.5 text-sm text-ink-soft">
                <p className="font-semibold text-ink">A good letter says:</p>
                <ul className="info-tips mt-1 grid gap-0.5">
                  <li>what you would organize: a league, a cup, a weekend tournament;</li>
                  <li>for whom, and where the matches would take place;</li>
                  <li>the events you have run before, if any.</li>
                </ul>
              </div>
              <textarea {...register('motivation')} {...attributes} rows={8} maxLength={MOTIVATION_MAX}
                aria-describedby={['request-motivation-tips', 'request-motivation-count', attributes['aria-describedby']].filter(Boolean).join(' ')}
                placeholder="I coach a youth team in my neighbourhood and would like to run a summer league for the local clubs…" />
              <span id="request-motivation-count" className={`justify-self-end text-xs font-semibold ${length < MOTIVATION_MIN ? 'text-muted' : 'text-positive'}`}>
                {length < MOTIVATION_MIN ? `${length} of ${MOTIVATION_MIN} characters needed` : `${length} / ${MOTIVATION_MAX} characters`}
              </span>
            </div>
          )}
        </AccountField>
        <label className="flex items-start gap-2.5 text-sm leading-[1.5]">
          <input type="checkbox" {...register('fair')} aria-invalid={errors.fair ? true : undefined}
            aria-describedby={errors.fair ? 'request-fair-error' : undefined} className="mt-0.5 size-[18px] flex-none accent-green" />
          <span>I will run my tournaments fairly and record the results truthfully, as the <Link className="info-link" to="/terms#organizers">Terms of Service</Link> ask.</span>
        </label>
        {errors.fair && <p id="request-fair-error" className="-mt-2 text-sm text-danger">{errors.fair.message}</p>}
        {failure && <p className="rounded-[10px] bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{failure}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="button button--solid !m-0" disabled={!open || send.isPending} aria-disabled={!open || send.isPending}>
            {send.isPending ? 'Sending…' : 'Send my request'}
          </button>
          <span className="text-sm text-muted">An admin reads every request, usually within a few days.</span>
        </div>
      </form>
    </Card>
  );
}

function RequestStatus({ request }: { request: OrganizerRequest }) {
  if (request.status === 'approved') {
    return (
      <Card>
        <CheckCircle2 size={34} aria-hidden="true" className="text-green" />
        <CardTitle>You’re an organizer</CardTitle>
        <p className="text-ink-soft">Your request was approved on {day(request.decidedAt ?? request.createdAt)}. Log out and back in, then create your first tournament.</p>
        <div className="info-actions"><Link className="button button--solid" to="/account/tournaments/new">Create a tournament</Link></div>
      </Card>
    );
  }
  return (
    <Card>
      <Clock3 size={34} aria-hidden="true" className="text-warning" />
      <CardTitle>Request sent</CardTitle>
      <p className="text-ink-soft">You asked for the organizer role on {day(request.createdAt)}. An admin will read your letter and answer here, usually within a few days.</p>
      <blockquote className="m-0 rounded-[10px] border-l-4 border-lime bg-surface px-4 py-3 text-sm leading-[1.6] whitespace-pre-line text-ink-soft">
        {request.motivation.length > 280 ? `${request.motivation.slice(0, 280)}…` : request.motivation}
      </blockquote>
      <p className="text-sm text-muted">Sent as {request.fullName} · {request.email}</p>
    </Card>
  );
}

function OrganizerRequestCard() {
  const { auth } = useSession();
  const canOrganize = useCanOrganize();
  const mine = useMyOrganizerRequest();
  const profile = useMyProfile();

  if (auth.status === 'loading') return <Card><p role="status">Loading…</p></Card>;
  if (auth.status === 'guest') {
    return (
      <Card>
        <ShieldCheck size={34} aria-hidden="true" className="text-green" />
        <CardTitle>Become an organizer</CardTitle>
        <p className="text-ink-soft">Organizers create and run tournaments on PITCH. Log in to send your request to an admin: we need your account to give you the role.</p>
        <div className="info-actions">
          <Link className="button button--solid" to="/login" state={{ from: '/contact' }}>Log in</Link>
          <Link className="button match-outline !mt-0" to="/register" state={{ from: '/contact' }}>Create an account</Link>
        </div>
      </Card>
    );
  }
  if (canOrganize) {
    return (
      <Card>
        <Trophy size={34} aria-hidden="true" className="text-green" />
        <CardTitle>You’re already an organizer</CardTitle>
        <p className="text-ink-soft">You can create tournaments and run them from your dashboard.</p>
        <div className="info-actions"><Link className="button button--solid" to="/account/tournaments/new">Create a tournament</Link></div>
      </Card>
    );
  }
  if (mine.isPending || profile.isPending) return <Card><p role="status">Loading your request…</p></Card>;
  if (mine.isError) return <Card><p role="alert">{apiErrorText(mine.error, 'Your request could not be loaded. Please try again later.')}</p></Card>;

  const ready = profile.data?.status === 'ready' ? profile.data.profile : null;
  const defaults: RequestValues = {
    fullName: ready ? `${ready.firstName} ${ready.lastName}`.trim() : '',
    email: auth.identity.email,
    motivation: '',
    fair: false,
  };
  const latest = mine.data.available ? mine.data.request : null;
  if (latest && latest.status !== 'declined') return <RequestStatus request={latest} />;
  return <RequestForm defaults={defaults} open={mine.data.available} declined={latest ?? undefined} />;
}

const help: { icon: typeof LifeBuoy; title: string; body: ReactNode }[] = [
  { icon: Trophy, title: 'A question about a tournament?', body: <>Its page has the dates, the teams and every result. To join one, <Link className="info-link" to="/tournaments">browse the tournaments</Link>.</> },
  { icon: LifeBuoy, title: 'A problem with your account?', body: <>Change your profile, password or two-factor sign-in in <Link className="info-link" to="/account/settings">Settings</Link>.</> },
  { icon: ShieldCheck, title: 'About your data', body: <>Read what we keep and why in the <Link className="info-link" to="/privacy">Privacy Policy</Link>.</> },
];

export default function ContactPage() {
  return (
    <div className="matches-page info-page">
      <InfoBand eyebrow="Contact" title="Get in touch">
        <p>Want to run your own tournaments? Ask for the organizer role here. For everything else, the answers are below.</p>
      </InfoBand>
      <div className="wrap info-body">
        <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(260px,1fr)] items-start gap-6 tablet:grid-cols-1">
          <OrganizerRequestCard />
          <aside className="grid gap-4" aria-label="Other questions">
            <section className="info-card !p-5" aria-labelledby="steps-title">
              <h2 id="steps-title" className="info-mini-heading">How it works</h2>
              <ol className="m-0 grid list-none gap-3 p-0">
                {['You send your request with a short letter.', 'An admin reads it, usually within a few days.', 'Once approved, you create your first tournament.'].map((step, index) => (
                  <li key={step} className="flex gap-3 text-sm leading-[1.5] text-ink-soft">
                    <span className="grid size-7 flex-none place-items-center rounded-full bg-lime text-sm font-extrabold text-ink">{index + 1}</span>{step}
                  </li>
                ))}
              </ol>
            </section>
            {help.map(({ icon: Icon, title, body }) => (
              <section key={title} className="info-card !flex-row !gap-3.5 !p-5" aria-label={title}>
                <Icon size={22} aria-hidden="true" className="mt-0.5 flex-none text-green" />
                <div className="grid gap-1">
                  <h2 className="info-small-title">{title}</h2>
                  <p className="!text-sm">{body}</p>
                </div>
              </section>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}
