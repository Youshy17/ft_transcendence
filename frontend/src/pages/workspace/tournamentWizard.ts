import { knockoutHint } from '../../components/dashboard/dashboardModel';
import type { TournamentFormValues } from './workspaceSchemas';

type Field = keyof TournamentFormValues;

// The organize wizard: each step checks its own fields before the next one opens.
export const wizardSteps: readonly { label: string; intro: string; fields: readonly Field[] }[] = [
  { label: 'Basics', intro: 'Give your tournament a name and say who can play.', fields: ['name', 'description', 'gender'] },
  {
    label: 'Format and rules',
    intro: 'How teams play each other, and how long a match lasts.',
    fields: ['format', 'legs', 'pointsWin', 'pointsDraw', 'pointsLoss', 'halfDurationMinutes', 'minPlayersPerTeam', 'maxPlayersPerTeam'],
  },
  { label: 'Dates', intro: 'When teams can sign up, and when the first matches are played.', fields: ['registrationDeadline', 'startDate', 'endDate'] },
  { label: 'Teams and review', intro: 'How many teams can take part. Then check everything before you create it.', fields: ['minTeams', 'maxTeams', 'openNow'] },
];

// The first step with a problem, for the final check.
export function stepWithError(errors: Partial<Record<string, unknown>>): number | undefined {
  const index = wizardSteps.findIndex(({ fields }) => fields.some((field) => errors[field]));
  return index === -1 ? undefined : index + 1;
}

// Team size presets: they fill in the match length and the player numbers (substitutes included).
export const teamSizes = [
  { id: '5', label: '5-a-side', half: '20', minPlayers: '5', maxPlayers: '8' },
  { id: '7', label: '7-a-side', half: '30', minPlayers: '7', maxPlayers: '12' },
  { id: '11', label: '11-a-side', half: '45', minPlayers: '11', maxPlayers: '18' },
] as const;

export type TeamSize = (typeof teamSizes)[number];

export function teamSizeOf(half: string, minPlayers: string, maxPlayers: string): TeamSize | undefined {
  return teamSizes.find((size) => size.half === half.trim() && size.minPlayers === minPlayers.trim() && size.maxPlayers === maxPlayers.trim());
}

const pad = (value: number) => String(value).padStart(2, '0');
const localDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// The earliest values the date fields accept, in the browser's time zone.
export function dateLimits(now = new Date()) {
  return { today: localDay(now), now: `${localDay(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}` };
}

// Two weeks for teams to sign up, closing at 20:00, then the first matches three days later.
export function suggestedDates(now = new Date()) {
  const close = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14, 20, 0);
  const start = new Date(close.getFullYear(), close.getMonth(), close.getDate() + 3);
  return { registrationDeadline: `${localDay(close)}T20:00`, startDate: localDay(start) };
}

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const momentFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// "2027-01-09" is a calendar day: read it in local time, not as midnight UTC.
export function formatDay(value: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00`) : new Date(NaN);
  return Number.isNaN(date.getTime()) ? '' : dayFormat.format(date);
}

export function formatMoment(value: string): string {
  const date = value ? new Date(value) : new Date(NaN);
  return Number.isNaN(date.getTime()) ? '' : momentFormat.format(date);
}

// A number field left empty uses the service default.
const countOr = (value: string, fallback: number) => (/^\d+$/.test(value.trim()) ? Number(value) : fallback);

export function teamRange(values: Pick<TournamentFormValues, 'minTeams' | 'maxTeams'>): string {
  return `${countOr(values.minTeams, 2)} to ${countOr(values.maxTeams, 16)}`;
}

export function playerRange(values: Pick<TournamentFormValues, 'minPlayersPerTeam' | 'maxPlayersPerTeam'>): string {
  return `${countOr(values.minPlayersPerTeam, 1)} to ${countOr(values.maxPlayersPerTeam, 11)}`;
}

export function leaguePoints(values: Pick<TournamentFormValues, 'pointsWin' | 'pointsDraw' | 'pointsLoss'>): string {
  return `${countOr(values.pointsWin, 3)} for a win, ${countOr(values.pointsDraw, 1)} for a draw, ${countOr(values.pointsLoss, 0)} for a loss`;
}

// What the maximum number of teams means for the bracket or the league table.
export function teamsHint(values: Pick<TournamentFormValues, 'format' | 'maxTeams' | 'legs'>): string {
  const teams = countOr(values.maxTeams, 16);
  if (teams < 2 || teams > 64) return '';
  if (values.format === 'single_elimination') return knockoutHint(teams);
  const matches = (teams - 1) * Number(values.legs);
  return `With ${teams} teams, each team plays ${matches} matches.`;
}
