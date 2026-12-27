import { z } from 'zod';
import type { CreateUser, UpdateUser } from '../api/userTypes';
import { isNationality } from '../data/countries';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

// auth-service limit, in bytes: accents and emojis count for more than one
const newPassword = z.string().min(8, 'Use at least 8 characters.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use a shorter password (72 characters at most).');

export const registrationSchema = z.object({
  email: z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'),
  password: newPassword,
  confirmPassword: z.string().min(1, 'Confirm your password.'),
}).refine(({ password, confirmPassword }) => password === confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.',
}).transform(({ email, password }) => ({ email, password }));

// Settings. An account made with Google has no current password the first time.
export const passwordSchema = (hasPassword: boolean) => z.object({
  currentPassword: hasPassword ? z.string().min(1, 'Enter your current password.') : z.string(),
  newPassword,
  confirmPassword: z.string().min(1, 'Confirm your new password.'),
}).refine((values) => values.newPassword === values.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' });

// The code sent by email. Spaces from a copy and paste are ignored.
export const twoFactorSchema = z.object({
  code: z.string().transform((value) => value.replace(/\s/g, '')).pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.')),
});

// user-service rules: letters of any alphabet, with one hyphen, space or apostrophe between two letters (Jean-Luc, O'Brien)
const NAME = /^\p{L}[\p{L}\p{M}]*(?:[-' ’]\p{L}[\p{L}\p{M}]*)*$/u;
const name = (label: string) => z.string().trim().min(1, `Enter your ${label}.`).max(100, 'Use 100 characters or fewer.')
  .regex(NAME, 'Use letters only, with one hyphen, space or apostrophe between two letters.');

// user-service accepts ages 12 to 120, counted on today's date in UTC
const MIN_AGE = 12;
const MAX_AGE = 120;
const ageOn = (birth: string, day: string) => Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - (day.slice(5) < birth.slice(5) ? 1 : 0);

const profileFields = z.object({
  firstName: name('first name'),
  lastName: name('last name'),
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,50}$/, 'Use 3–50 letters, numbers or underscores.'),
  dateOfBirth: z.iso.date({ error: 'Enter a valid date of birth.' }).refine((birth) => {
    const age = ageOn(birth, new Date().toISOString().slice(0, 10));
    return age >= MIN_AGE && age <= MAX_AGE;
  }, `You must be ${MIN_AGE} to ${MAX_AGE} years old.`),
  nationality: z.string().trim().min(1, 'Choose your nationality.').refine(isNationality, 'Choose your nationality from the list.'),
  // user-service MaxLength(500)
  bio: z.string().trim().max(500, 'Use 500 characters or fewer.'),
});

export type ProfileFormValues = z.input<typeof profileFields>;

// The profile picture is uploaded separately (Settings), after the profile exists.
export const profileSchema = profileFields.transform(({ bio, ...required }): CreateUser => ({
  ...required,
  ...(bio ? { bio } : {}),
}));

// Settings: an emptied bio is cleared on the server.
export const profileUpdateSchema = profileFields.transform(({ bio, ...required }): UpdateUser => ({
  ...required,
  bio: bio || null,
}));

const wholeNumber = (label: string, min: number, max: number) => z.coerce.number<string>({ error: `Enter ${label}.` })
  .int(`Enter ${label} as a whole number.`)
  .min(min, `${label[0].toUpperCase()}${label.slice(1)} must be at least ${min}.`)
  .max(max, `${label[0].toUpperCase()}${label.slice(1)} must be at most ${max}.`);

// user-service CreatePlayerProfileDto
export const playerProfileSchema = z.object({
  // Selects start empty, so the input is a string and the output the service's enum.
  position: z.string().pipe(z.enum(['goalkeeper', 'defender', 'midfielder', 'forward'], { error: 'Choose a position.' })),
  preferredFoot: z.string().pipe(z.enum(['left', 'right', 'both'], { error: 'Choose your preferred foot.' })),
  height: wholeNumber('a height in cm', 100, 250),
  weight: wholeNumber('a weight in kg', 30, 200),
  jerseyNumber: wholeNumber('a jersey number', 1, 99),
  gender: z.string().pipe(z.enum(['male', 'female'], { error: 'Choose your gender.' })),
});

export type PlayerProfileFormValues = z.input<typeof playerProfileSchema>;
