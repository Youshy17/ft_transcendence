import { apiErrorCode } from '../../api/errors';
import type { CorrectionInput } from '../../api/matchQueries';
import { sortEvents } from '../../api/matchSocket';
import type { Lineups, Match, MatchEvent } from '../../api/matchTypes';
import type { Sides } from '../../components/matches/matchModel';
import { matchErrorText, pitchOf, sideKeys } from './matchControl';
import type { Pitch, SideKey } from './matchControl';

// A correction of a finished match, as match-service takes it (POST /:id/corrections, lib/matchRules.js): goals and
// cards can be removed or added, the knockout decision changed, or the win awarded. The server plays the whole match
// again and counts the score from the goals, so the preview here does the same.

export type AddedEvent = {
  key: string;
  type: 'goal' | 'card';
  teamId: string;
  playerId: string;
  assistPlayerId: string | null;
  ownGoal: boolean;
  card: 'yellow' | 'red' | null;
  minute: number;
};

export type Decision = {
  // the team given the win whatever the score, or null when the score decides
  awardedTo: string | null;
  // a knockout won in normal time or extra time
  decidedBy: 'regular' | 'extra_time';
  penalties: Record<SideKey, number>;
};

export type Draft = { removed: ReadonlySet<string>; added: readonly AddedEvent[]; decision: Decision };

export function initialDecision(match: Match): Decision {
  return {
    awardedTo: match.awarded ? match.winnerTeamId : null,
    decidedBy: match.decidedBy === 'extra_time' ? 'extra_time' : 'regular',
    penalties: { home: match.penaltiesHome ?? 0, away: match.penaltiesAway ?? 0 },
  };
}

// Past every saved event: the server saves the new ones now, goals first then cards, in the order sent.
const LATER = Date.UTC(9999, 0, 1);

function asEvent(match: Match, item: AddedEvent, order: number): MatchEvent {
  return {
    id: item.key,
    matchId: match.id,
    type: item.type,
    teamId: item.teamId,
    minute: item.minute,
    playerId: item.playerId,
    assistPlayerId: item.assistPlayerId,
    ownGoal: item.ownGoal,
    card: item.card,
    playerInId: null,
    createdAt: new Date(LATER + order).toISOString(),
  };
}

export function addedInOrder(added: readonly AddedEvent[]): AddedEvent[] {
  return [...added.filter((item) => item.type === 'goal'), ...added.filter((item) => item.type === 'card')];
}

// The timeline as it will be after the correction.
export function draftTimeline(match: Match, events: readonly MatchEvent[], draft: Pick<Draft, 'removed' | 'added'>): MatchEvent[] {
  const kept = events.filter((event) => !draft.removed.has(event.id));
  return sortEvents([...kept, ...addedInOrder(draft.added).map((item, order) => asEvent(match, item, order))]);
}

// Who was on the pitch at a minute, after everything that happened up to it.
export function pitchAt(lineups: Lineups, timeline: readonly MatchEvent[], minute: number): Record<SideKey, Pitch> {
  const before = timeline.filter((event) => event.minute <= minute);
  return { home: pitchOf(lineups.home, before), away: pitchOf(lineups.away, before) };
}

// The first event the corrected timeline makes impossible, as match-service would refuse it (replayTimeline).
export function timelineProblem(match: Match, lineups: Lineups, timeline: readonly MatchEvent[], nameOf: (id: string) => string):
  { eventId: string; text: string } | null {
  const teamOf = new Map<string, string>();
  const onPitch = new Set<string>();
  const bench = new Set<string>();
  const used = new Set<string>();
  const yellows = new Map<string, number>();
  for (const side of sideKeys) {
    const { teamId, starters, bench: substitutes } = lineups[side];
    for (const id of starters) { teamOf.set(id, teamId); onPitch.add(id); used.add(id); }
    for (const id of substitutes) { teamOf.set(id, teamId); bench.add(id); }
  }
  const other = (teamId: string) => (teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId);
  const notOn = (event: MatchEvent, id: string) =>
    ({ eventId: event.id, text: `${nameOf(id)} is not on the pitch at ${event.minute}' any more (sent off or substituted before), so the event at that minute can’t stay.` });

  for (const event of timeline) {
    if (event.type === 'goal') {
      const scorerTeam = event.ownGoal ? other(event.teamId) : event.teamId;
      if (!onPitch.has(event.playerId) || teamOf.get(event.playerId) !== scorerTeam) return notOn(event, event.playerId);
      const assist = event.assistPlayerId;
      if (assist && (!onPitch.has(assist) || teamOf.get(assist) !== event.teamId || assist === event.playerId)) return notOn(event, assist);
    } else if (event.type === 'card') {
      if (!onPitch.has(event.playerId) || teamOf.get(event.playerId) !== event.teamId) return notOn(event, event.playerId);
      const count = (yellows.get(event.playerId) ?? 0) + (event.card === 'yellow' ? 1 : 0);
      yellows.set(event.playerId, count);
      if (event.card === 'red' || count >= 2) onPitch.delete(event.playerId);
    } else {
      if (!onPitch.has(event.playerId) || teamOf.get(event.playerId) !== event.teamId) return notOn(event, event.playerId);
      const comingOn = event.playerInId ?? '';
      if (!bench.has(comingOn) || used.has(comingOn)) return notOn(event, comingOn);
      onPitch.delete(event.playerId);
      onPitch.add(comingOn);
      used.add(comingOn);
    }
  }
  return null;
}

export type Result = Pick<Match, 'homeScore' | 'awayScore' | 'winnerTeamId' | 'decidedBy' | 'penaltiesHome' | 'penaltiesAway' | 'awarded'>;
const RESULT_FIELDS = ['homeScore', 'awayScore', 'winnerTeamId', 'decidedBy', 'penaltiesHome', 'penaltiesAway', 'awarded'] as const;

// The result after the correction, worked out like match-service's correctedResult.
export function previewResult(match: Match, timeline: readonly MatchEvent[], decision: Decision): Result {
  const goals = timeline.filter((event) => event.type === 'goal');
  const homeScore = goals.filter((event) => event.teamId === match.homeTeamId).length;
  const awayScore = goals.filter((event) => event.teamId === match.awayTeamId).length;
  const base = { homeScore, awayScore, penaltiesHome: null, penaltiesAway: null };
  if (decision.awardedTo) return { ...base, winnerTeamId: decision.awardedTo, decidedBy: 'regular', awarded: true };
  if (match.knockout && homeScore === awayScore) {
    const { home, away } = decision.penalties;
    return {
      homeScore, awayScore, penaltiesHome: home, penaltiesAway: away, decidedBy: 'penalties', awarded: false,
      winnerTeamId: home === away ? null : home > away ? match.homeTeamId : match.awayTeamId,
    };
  }
  const winnerTeamId = homeScore > awayScore ? match.homeTeamId : awayScore > homeScore ? match.awayTeamId : null;
  return { ...base, winnerTeamId, decidedBy: match.knockout ? decision.decidedBy : 'regular', awarded: false };
}

export const resultChanged = (match: Match, result: Result) => RESULT_FIELDS.some((key) => match[key] !== result[key]);

// "Atlas FC win 4–3 on penalties", "A draw"...
export function describeResult(result: Result, sides: Sides): string {
  const winner = result.winnerTeamId === sides.home.id ? sides.home.name : result.winnerTeamId === sides.away.id ? sides.away.name : null;
  if (!winner) return 'A draw';
  if (result.awarded) return `${winner} awarded the win`;
  if (result.decidedBy === 'penalties') {
    const high = Math.max(result.penaltiesHome ?? 0, result.penaltiesAway ?? 0);
    const low = Math.min(result.penaltiesHome ?? 0, result.penaltiesAway ?? 0);
    return `${winner} win ${high}–${low} on penalties`;
  }
  return `${winner} win${result.decidedBy === 'extra_time' ? ' after extra time' : ''}`;
}

// What to send: only the result fields that need saying.
export function correctionBody(match: Match, draft: Draft, result: Result, reason: string): CorrectionInput {
  const added = addedInOrder(draft.added);
  const body: CorrectionInput = {
    reason: reason.trim(),
    removeEventIds: [...draft.removed],
    addGoals: added.filter((item) => item.type === 'goal')
      .map(({ teamId, playerId, assistPlayerId, minute, ownGoal }) => ({ teamId, playerId, assistPlayerId: ownGoal ? null : assistPlayerId, minute, ownGoal })),
    addCards: added.filter((item) => item.type === 'card')
      .map(({ teamId, playerId, card, minute }) => ({ teamId, playerId, card: card ?? 'yellow', minute })),
  };
  const awardedBefore = match.awarded ? match.winnerTeamId : null;
  if (draft.decision.awardedTo !== awardedBefore) body.awardedTo = draft.decision.awardedTo;
  // a field left out keeps the match's old value on the server, which may no longer fit the new score
  if (!result.awarded && match.knockout) {
    body.decidedBy = result.decidedBy ?? 'regular';
    body.penaltiesHome = result.penaltiesHome;
    body.penaltiesAway = result.penaltiesAway;
  }
  return body;
}

export const REASON_MAX = 500;

const errorTexts: Record<string, string> = {
  nothing_changed: 'This correction changes nothing. Remove or add an event, or change the result.',
  event_not_found: 'One of these events was already removed. The timeline is up to date now: check it again.',
  event_not_editable: 'Only goals and cards can be corrected.',
  invalid_minute: 'A minute is outside this match. Check the minutes of the new events.',
  next_match_started: 'The winner can’t change any more: the next match of the bracket has already started. Correct that match instead.',
  tournament_cancelled: 'The tournament was cancelled: its results can no longer change.',
  match_not_finished: 'This match is not finished.',
  forbidden: 'Only an admin or the organizer who created this tournament can correct a finished match.',
  invalid_input: 'Something in the correction is not valid. Check the reason (1 to 500 characters) and the new events.',
};

export function correctionErrorText(error: unknown): string {
  const code = apiErrorCode(error);
  return (code && errorTexts[code]) || matchErrorText(error);
}
