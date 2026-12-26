import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { useCanRunMatches, useTeam, useTournament } from '../../api/competitionQueries';
import { apiStatus } from '../../api/errors';
import { useCanManage } from '../../api/queryHelpers';
import { useMatch, useMatchEvents, useMatchLineups, useMatchPlayers, useMatchTournaments } from '../../api/matchQueries';
import { useLiveMatches } from '../../api/matchSocket';
import { publicName } from '../../api/userQueries';
import { roundName, sidesOf } from '../../components/matches/matchModel';
import { ButtonLink, EmptyState, ErrorText, Notice, PageHeader, PageSkeleton } from '../../components/dashboard/WorkspaceUi';
import { CorrectionStage } from './MatchCorrection';
import { LineupStage } from './MatchLineups';
import { FinishedStage, LiveStage } from './MatchLive';
import type { ControlData } from './matchControl';

// Run one match: lineups before kick-off, then goals, cards and substitutions, then full time. ?correct opens the
// correction of a finished match.
export default function MatchControlPage() {
  const { matchId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [saved, setSaved] = useState(false);
  useLiveMatches({ matchId });
  const match = useMatch(matchId);
  const events = useMatchEvents(matchId);
  const lineups = useMatchLineups(matchId);
  const current = match.data;
  const tournament = useTournament(current?.tournamentId);
  // an admin, the tournament's creator or one of its moderators: the same rule as match-service
  const canRun = useCanRunMatches(tournament.data);
  // corrections: an admin, or the organizer who created the tournament (match-service's assertCanCorrect)
  const canCorrect = useCanManage(tournament.data);
  const info = useMatchTournaments(current ? [current.tournamentId] : []).get(current?.tournamentId ?? '');
  const home = useTeam(current?.homeTeamId);
  const away = useTeam(current?.awayTeamId);
  const players = useMatchPlayers([...(home.data?.members ?? []), ...(away.data?.members ?? [])].map((member) => member.userId));

  if (match.isError) {
    const missing = apiStatus(match.error) === 404;
    return (
      <>
        <PageHeader eyebrow="Match control" title={missing ? 'Match not found' : 'Match control'} back={{ to: '/account/organizing', label: 'Organizing' }} />
        {missing ? <EmptyState icon={ShieldAlert}>This match doesn&#39;t exist, or it was removed.</EmptyState> : <ErrorText error={match.error} />}
      </>
    );
  }
  const loading = !current || events.isPending || lineups.isPending || tournament.isPending || home.isPending || away.isPending || players.isLoading
    || (tournament.isSuccess && canRun === undefined);
  if (loading) return <PageSkeleton label="Loading the match…" />;

  const tournamentPath = `/account/tournaments/${current.tournamentId}`;
  const back = { to: tournamentPath, label: tournament.data?.name ?? 'Tournament' };
  const sides = sidesOf(current, info);
  const title = `${sides.home.name} vs ${sides.away.name}`;
  const round = roundName(current, info);
  const wantsCorrection = params.has('correct') && current.status === 'finished';
  const correcting = wantsCorrection && canCorrect;
  const stopCorrecting = () => setParams((value) => { value.delete('correct'); return value; }, { replace: true });
  const publicLink = (
    <ButtonLink variant="ghost" to={`/matches/${current.id}`}><ExternalLink size={14} aria-hidden="true" />Public page</ButtonLink>
  );

  const failed = [events, lineups, tournament, home, away].find((query) => query.isError);
  if (failed || !events.data || !lineups.data || !tournament.data || !home.data || !away.data) {
    return (
      <>
        <PageHeader eyebrow="Match control" title={title} back={back} actions={publicLink} />
        <ErrorText error={failed?.error} fallback="The match could not be loaded. Please try again." />
      </>
    );
  }
  if (!canRun) {
    return (
      <>
        <PageHeader eyebrow="Match control" title={title} back={back} actions={publicLink} />
        <EmptyState icon={ShieldAlert}>Only the tournament&#39;s organizer, its moderators or an admin can run this match. You can follow it on the public page.</EmptyState>
      </>
    );
  }

  const data: ControlData = {
    match: current,
    sides,
    events: events.data,
    lineups: lineups.data,
    rosters: { home: home.data.members, away: away.data.members },
    nameOf: (userId) => publicName(players.data?.get(userId), 'Player'),
    expectedStarters: tournament.data.minPlayersPerTeam,
    tournamentPath,
  };

  return (
    <>
      <PageHeader eyebrow={[tournament.data.name, round, correcting ? 'Correct result' : 'Match control'].filter(Boolean).join(' · ')} title={title} back={back} actions={publicLink} />
      {current.status === 'scheduled' && <LineupStage key={current.id} data={data} />}
      {current.status === 'live' && <LiveStage key={current.id} data={data} />}
      {wantsCorrection && !canCorrect && (
        <Notice tone="warning" icon={ShieldAlert}>Only an admin or the organizer who created this tournament can correct a finished match.</Notice>
      )}
      {correcting && <CorrectionStage key={current.id} data={data} onCancel={stopCorrecting} onDone={() => { setSaved(true); stopCorrecting(); }} />}
      {current.status === 'finished' && !correcting && (
        <FinishedStage data={data} saved={saved} onCorrect={canCorrect ? () => { setSaved(false); setParams({ correct: '' }); } : undefined} />
      )}
      {current.status === 'cancelled' && <EmptyState icon={ShieldAlert}>This match was cancelled.</EmptyState>}
    </>
  );
}
