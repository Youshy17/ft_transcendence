import { displayNameFor } from '../../api/accountQueries';
import type { FixtureStatus, TeamStatus, TournamentFormat, TournamentGender, TournamentStatus } from '../../api/competitionTypes';
import { avatarSrc } from '../../api/userQueries';
import type { PlayerGender, PlayerPosition, PreferredFoot, UserProfile } from '../../api/userTypes';

// Frontend presentation data, mapped from confirmed service DTOs.
export type DashboardViewModel = {
  user: {
    displayName: string;
    email: string;
    username: string;
    nationality: string;
    avatarUrl?: string;
  };
};

export function dashboardViewFor(profile: UserProfile): DashboardViewModel {
  return {
    user: {
      displayName: displayNameFor(profile),
      email: profile.email,
      username: profile.username,
      nationality: profile.nationality,
      avatarUrl: avatarSrc(profile.avatarUrl),
    },
  };
}

export const teamStatusLabels: Record<TeamStatus, string> = {
  forming: 'Forming',
  pending: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function initialsFor(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join('');

  return initials || 'P';
}

export const tournamentStatusLabels: Record<TournamentStatus, string> = {
  draft: 'Draft',
  registration_open: 'Registration open',
  registration_closed: 'Registration closed',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const formatLabels: Record<TournamentFormat, string> = {
  single_elimination: 'Knockout',
  round_robin: 'League',
};

export const tournamentGenderLabels: Record<TournamentGender, string> = { men: "Men's", women: "Women's", mixed: 'Mixed' };
// who may play, in a sentence
export const whoCanPlay: Record<TournamentGender, string> = { men: 'Men only', women: 'Women only', mixed: 'Everybody (mixed)' };
export const genderLabels: Record<PlayerGender, string> = { male: 'Male', female: 'Female' };

// Why this player cannot play in this tournament, or null: the same rule as competition-service (teams/gender-rule.ts).
export function genderProblem(tournament: TournamentGender, player: PlayerGender | null): 'gender_required' | 'gender_not_allowed' | null {
  if (tournament === 'mixed') return null;
  if (player === null) return 'gender_required';
  return player === (tournament === 'men' ? 'male' : 'female') ? null : 'gender_not_allowed';
}

// two halves: "2 × 45 min"
export const matchLength = (halfMinutes: number) => `2 × ${halfMinutes} min`;

export const fixtureStatusLabels: Record<FixtureStatus, string> = {
  waiting: 'Waiting for teams',
  scheduled: 'Scheduled',
  live: 'Live',
  finished: 'Finished',
  bye: 'Bye',
  cancelled: 'Cancelled',
};

export const positionLabels: Record<PlayerPosition, string> = {
  goalkeeper: 'Goalkeeper',
  defender: 'Defender',
  midfielder: 'Midfielder',
  forward: 'Forward',
};

export const footLabels: Record<PreferredFoot, string> = { left: 'Left', right: 'Right', both: 'Both' };

// Status tone for badges: positive, neutral, warning or negative.
export type Tone = 'positive' | 'neutral' | 'warning' | 'negative';

export const tournamentTone: Record<TournamentStatus, Tone> = {
  draft: 'neutral',
  registration_open: 'positive',
  registration_closed: 'warning',
  in_progress: 'positive',
  completed: 'neutral',
  cancelled: 'negative',
};

export const teamTone: Record<TeamStatus, Tone> = {
  forming: 'neutral',
  pending: 'warning',
  approved: 'positive',
  rejected: 'negative',
};

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not set' : dateFormat.format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date to be confirmed' : dateTimeFormat.format(date);
}

// Destructive actions ask once before they run.
export function confirmAction(message: string): boolean {
  return window.confirm(message);
}

// ISO date-time -> value for <input type="datetime-local"> in the viewer's time zone.
export function toDateTimeInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

// How a knockout fills up: with a team count that is not a power of 2, the top seeds skip round 1.
export function knockoutHint(teams: number): string {
  if (!Number.isInteger(teams) || teams < 2) return '';
  const size = 2 ** Math.ceil(Math.log2(teams));
  const byes = size - teams;
  if (byes === 0) return `${teams} teams fill the bracket exactly: no byes.`;
  return `With ${teams} teams, the top ${byes} ${byes === 1 ? 'seed skips' : 'seeds skip'} the first round (a bye).`;
}
