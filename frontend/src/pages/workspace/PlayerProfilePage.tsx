import { useState } from 'react';
import { Link } from 'react-router';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChartNoAxesColumn, CircleUserRound, PenLine, VenusAndMars } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTournamentNames } from '../../api/competitionQueries';
import { apiErrorText } from '../../api/errors';
import { useAccountId } from '../../api/queryHelpers';
import { usePlayerStats } from '../../api/statsQueries';
import { useDeletePlayerProfile, usePlayerProfile, useSavePlayerProfile } from '../../api/userQueries';
import type { PlayerProfile } from '../../api/userTypes';
import { AccountField, AccountInput } from '../../components/account/AccountField';
import { confirmAction, footLabels, genderLabels, positionLabels } from '../../components/dashboard/dashboardModel';
import { Button, ButtonLink, DetailList, EmptyState, ErrorText, LoadingText, PageHeader, Panel } from '../../components/dashboard/WorkspaceUi';
import { profilePath } from '../../components/profilePath';
import { ui } from '../../components/dashboard/uiClasses';
import { playerProfileSchema } from '../accountSchemas';

const GENDER_NOTE = "Men's and women's tournaments check it. You choose it once: after that only an administrator can change it.";

function PlayerForm({ player, onDone }: { player?: PlayerProfile; onDone?: () => void }) {
  const save = useSavePlayerProfile(Boolean(player));
  // chosen once: a new profile, or one made before gender existed (null), asks for it
  const askGender = !player || player.gender === null;
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(playerProfileSchema),
    defaultValues: {
      position: player?.position ?? '',
      preferredFoot: player?.preferredFoot ?? '',
      height: player ? String(player.height) : '',
      weight: player ? String(player.weight) : '',
      jerseyNumber: player ? String(player.jerseyNumber) : '',
      gender: player?.gender ?? '',
    },
  });

  const submit = handleSubmit(async ({ gender, ...values }) => {
    try {
      await save.mutateAsync(askGender ? { ...values, gender } : values);
      onDone?.();
    } catch (error) {
      setError('root', { message: apiErrorText(error, 'Your player profile could not be saved.') });
    }
  });

  return (
    <form className="account-form workspace-form" noValidate onSubmit={submit}>
      {askGender ? (
        <AccountField id="player-gender" label="Gender" hint={GENDER_NOTE} error={errors.gender?.message}>
          {(attributes) => (
            <select {...register('gender')} {...attributes}>
              <option value="" disabled>Choose your gender</option>
              {Object.entries(genderLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
        </AccountField>
      ) : player?.gender && (
        <p className={ui.panelText}>Gender: {genderLabels[player.gender]}. Only an administrator can change it.</p>
      )}
      <div className="account-pair">
        <AccountField id="player-position" label="Position" error={errors.position?.message}>
          {(attributes) => (
            <select {...register('position')} {...attributes}>
              <option value="" disabled>Choose a position</option>
              {Object.entries(positionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
        </AccountField>
        <AccountField id="player-foot" label="Preferred foot" error={errors.preferredFoot?.message}>
          {(attributes) => (
            <select {...register('preferredFoot')} {...attributes}>
              <option value="" disabled>Choose a foot</option>
              {Object.entries(footLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
        </AccountField>
      </div>
      <div className="account-pair">
        <AccountInput {...register('height')} id="player-height" label="Height" unit="cm" inputMode="numeric" autoComplete="off"
          placeholder="180" required hint="In centimetres, from 100 to 250." error={errors.height?.message} />
        <AccountInput {...register('weight')} id="player-weight" label="Weight" unit="kg" inputMode="numeric" autoComplete="off"
          placeholder="75" required hint="In kilograms, from 30 to 200. Only you can see it." error={errors.weight?.message} />
      </div>
      <div className="account-pair">
        <AccountInput {...register('jerseyNumber')} id="player-jersey" label="Jersey number" unit="#" inputMode="numeric" autoComplete="off"
          placeholder="10" required hint="From 1 to 99." error={errors.jerseyNumber?.message} />
      </div>
      <div className={ui.buttonRow}>
        <Button type="submit" variant="primary" pending={isSubmitting}>{player ? 'Save changes' : 'Create player profile'}</Button>
        {onDone && player && <Button variant="ghost" onClick={onDone}>Cancel</Button>}
      </div>
      {errors.root?.message && <p className={ui.error} role="alert">{errors.root.message}</p>}
    </form>
  );
}

// Career totals and one row per tournament, from stats-service.
function StatsPanel() {
  const stats = usePlayerStats(useAccountId());
  const rows = stats.data?.byTournament ?? [];
  const names = useTournamentNames(rows.map((row) => row.tournamentId));
  const totals = stats.data?.totals;

  return (
    <Panel title="Statistics" icon={ChartNoAxesColumn}>
      {stats.isPending ? <LoadingText /> : stats.isError ? <ErrorText error={stats.error} fallback="Your statistics could not be loaded." /> : (
        <>
          <DetailList items={[
            ['Matches played', String(totals?.matchesPlayed ?? 0)],
            ['Starts', String(totals?.starts ?? 0)],
            ['Goals', String(totals?.goals ?? 0)],
            ['Assists', String(totals?.assists ?? 0)],
            ['Yellow cards', String(totals?.yellowCards ?? 0)],
            ['Red cards', String(totals?.redCards ?? 0)],
          ]} />
          {rows.length > 0 && (
            <div className="workspace-table-wrap">
              <table className="workspace-table">
                <caption className="visually-hidden">Statistics by tournament</caption>
                <thead>
                  <tr><th scope="col" data-align="start">Tournament</th><th scope="col" title="Matches played">P</th><th scope="col" title="Goals">G</th><th scope="col" title="Assists">A</th><th scope="col" title="Yellow cards">Y</th><th scope="col" title="Red cards">R</th></tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.tournamentId}>
                      <th scope="row">
                        <Link className="workspace-row-link" to={`/account/tournaments/${row.tournamentId}`}>{names.get(row.tournamentId) ?? 'Tournament'}</Link>
                        {row.teamName && <><br /><small>{row.teamName}</small></>}
                      </th>
                      <td>{row.matchesPlayed}</td><td>{row.goals}</td><td>{row.assists}</td><td>{row.yellowCards}</td><td>{row.redCards}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={ui.panelText}>Counted from the matches as they are played.</p>
        </>
      )}
    </Panel>
  );
}

function PlayerView({ player }: { player: PlayerProfile }) {
  const [editing, setEditing] = useState(false);
  const remove = useDeletePlayerProfile();

  const deleteProfile = () => {
    if (confirmAction('Delete your player profile? You cannot join teams without one.')) remove.mutate();
  };

  return (
    <div className="workspace-content-grid">
      <div className="workspace-left-stack">
        {player.gender === null && !editing && (
          <Panel title="Choose your gender" icon={VenusAndMars}>
            <EmptyState icon={VenusAndMars} compact>
              <p>Until you choose it, you can only play in mixed tournaments. {GENDER_NOTE}</p>
            </EmptyState>
            <Button variant="primary" onClick={() => setEditing(true)}>Choose my gender</Button>
          </Panel>
        )}
        <Panel title="Player details" icon={CircleUserRound}
          actions={!editing && <Button variant="ghost" onClick={() => setEditing(true)}><PenLine size={14} aria-hidden="true" />Edit</Button>}>
          {editing ? <PlayerForm player={player} onDone={() => setEditing(false)} /> : (
            <DetailList items={[
              ['Gender', player.gender ? genderLabels[player.gender] : 'Not set'],
              ['Position', positionLabels[player.position]],
              ['Preferred foot', footLabels[player.preferredFoot]],
              ['Height', `${player.height} cm`],
              ['Weight', `${player.weight} kg`],
              ['Jersey number', `#${player.jerseyNumber}`],
            ]} />
          )}
        </Panel>
      </div>
      <div className="workspace-right-stack">
        <StatsPanel />
        <Panel title="Delete player profile" icon={CircleUserRound}>
          <p className={ui.panelText}>You keep your account. You can create a new player profile later.</p>
          <Button variant="danger" pending={remove.isPending} onClick={deleteProfile}>Delete player profile</Button>
          <ErrorText error={remove.error} />
        </Panel>
      </div>
    </div>
  );
}

export default function PlayerProfilePage() {
  const player = usePlayerProfile();
  const accountId = useAccountId();

  return (
    <>
      <PageHeader eyebrow="Your football" title="Player profile" subtitle="Your position and details, shown to team leaders and teammates."
        actions={accountId && <ButtonLink to={profilePath(accountId)}>See your public page</ButtonLink>} />
      {player.isPending ? <LoadingText>Loading your player profile…</LoadingText> : player.isError ? (
        <ErrorText error={player.error} fallback="Your player profile could not be loaded." />
      ) : player.data.status === 'ready' ? <PlayerView player={player.data.player} /> : (
        <Panel title="Create your player profile" icon={CircleUserRound} className="workspace-panel--narrow">
          <p className={ui.panelText}>You need a player profile to create a team, join one or be invited.</p>
          <PlayerForm />
        </Panel>
      )}
    </>
  );
}
