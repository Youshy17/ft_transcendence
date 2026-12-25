import { z } from 'zod';

// competition-service CreateTeamDto / UpdateTeamDto (the service also collapses repeated spaces).
export const teamSchema = z.object({
  name: z.string().trim()
    .min(3, 'Use 3–50 characters.').max(50, 'Use 3–50 characters.')
    .regex(/^[\p{L}\p{N} .'_-]+$/u, "Use letters, numbers, spaces and . ' _ - only."),
  shortName: z.string().trim().toUpperCase()
    .refine((value) => !value || /^[A-Z0-9]{2,5}$/.test(value), 'Use 2–5 letters or digits.'),
  logoUrl: z.string().trim().max(500, 'Use a URL with 500 characters or fewer.')
    .refine((value) => !value || /^https?:\/\/\S+$/i.test(value), 'Enter an HTTP or HTTPS image URL.'),
});

const optionalCount = (min: number, max: number) => z.string().trim()
  .refine((value) => !value || (/^\d+$/.test(value) && Number(value) >= min && Number(value) <= max), `Enter a whole number from ${min} to ${max}.`);

type DateFields = { registrationDeadline: string; startDate: string; endDate: string };

// The service stores the start date as midnight UTC and compares the deadline with it.
function checkDates(value: DateFields, ctx: z.RefinementCtx) {
  const deadline = new Date(value.registrationDeadline);
  if (Number.isNaN(deadline.getTime())) {
    ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Choose when registration closes.' });
  } else if (deadline <= new Date()) {
    ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Registration must close in the future.' });
  } else if (deadline > new Date(`${value.startDate}T00:00:00Z`)) {
    ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Registration must close before the start date.' });
  }
  if (value.endDate && value.endDate < value.startDate) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'The end date must be on or after the start date.' });
  }
}

const tournamentName = z.string().trim().min(3, 'Use 3–100 characters.').max(100, 'Use 3–100 characters.');
const tournamentDescription = z.string().trim().max(2000, 'Use 2000 characters or fewer.');
// competition-service: 1 to 45 minutes in each half
const halfDurationMinutes = z.string().trim()
  .refine((value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 45, 'Enter a whole number from 1 to 45.');
const startDate = z.iso.date({ error: 'Choose a start date.' });
// men's, women's or mixed: required for a new tournament, editable while it is a draft
const tournamentGender = z.string().pipe(z.enum(['men', 'women', 'mixed'], { error: 'Choose who can play.' }));
const endDate = z.string().refine((value) => !value || z.iso.date().safeParse(value).success, 'Enter a valid date.');

// competition-service CreateTournamentDto. Cross-field rules are checked here and again by the service.
// They run even while other fields are still empty, so each step of the organize wizard can check its own fields.
export const tournamentSchema = z.object({
  name: tournamentName,
  description: tournamentDescription,
  format: z.enum(['single_elimination', 'round_robin']),
  gender: tournamentGender,
  registrationDeadline: z.string().min(1, 'Choose when registration closes.'),
  startDate,
  endDate,
  minTeams: optionalCount(2, 64),
  maxTeams: optionalCount(2, 64),
  minPlayersPerTeam: optionalCount(1, 50),
  maxPlayersPerTeam: optionalCount(1, 50),
  legs: z.enum(['1', '2']),
  halfDurationMinutes,
  pointsWin: optionalCount(0, 10),
  pointsDraw: optionalCount(0, 10),
  pointsLoss: optionalCount(0, 10),
  openNow: z.boolean(),
}).superRefine((value, ctx) => {
  checkDates(value, ctx);
  // league points: win > draw >= loss (defaults 3, 1, 0)
  const win = Number(value.pointsWin || 3);
  const draw = Number(value.pointsDraw || 1);
  const loss = Number(value.pointsLoss || 0);
  if (value.format === 'round_robin' && !(win > draw && draw >= loss)) {
    ctx.addIssue({ code: 'custom', path: ['pointsDraw'], message: 'Points must follow: win > draw ≥ loss.' });
  }
  if (value.minTeams && value.maxTeams && Number(value.minTeams) > Number(value.maxTeams)) {
    ctx.addIssue({ code: 'custom', path: ['maxTeams'], message: 'Use a maximum at least as large as the minimum.' });
  }
  if (value.minPlayersPerTeam && value.maxPlayersPerTeam && Number(value.minPlayersPerTeam) > Number(value.maxPlayersPerTeam)) {
    ctx.addIssue({ code: 'custom', path: ['maxPlayersPerTeam'], message: 'Use a maximum at least as large as the minimum.' });
  }
}, { when: () => true });

export type TournamentFormValues = z.input<typeof tournamentSchema>;
export type TournamentFormOutput = z.output<typeof tournamentSchema>;

// Once registration has opened, the service only lets these fields change, until the tournament starts.
export const tournamentEditSchema = z.object({
  name: tournamentName,
  description: tournamentDescription,
  gender: tournamentGender,
  registrationDeadline: z.string().min(1, 'Choose when registration closes.'),
  startDate,
  endDate,
  halfDurationMinutes,
}).superRefine(checkDates);

export type TournamentEditValues = z.input<typeof tournamentEditSchema>;
export type TournamentEditOutput = z.output<typeof tournamentEditSchema>;
