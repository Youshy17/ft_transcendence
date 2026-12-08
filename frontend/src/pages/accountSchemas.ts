import { z } from 'zod';
import type { CreateUser } from '../api/userTypes';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

export const registrationSchema = z.object({
  email: z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'),
  password: z.string().min(8, 'Use at least 8 characters.'),
  confirmPassword: z.string().min(1, 'Confirm your password.'),
}).refine(({ password, confirmPassword }) => password === confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.',
}).transform(({ email, password }) => ({ email, password }));

const imageUrl = z.url({ protocol: /^https?$/ });

export const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name.').max(100, 'Use 100 characters or fewer.'),
  lastName: z.string().trim().min(1, 'Enter your last name.').max(100, 'Use 100 characters or fewer.'),
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,50}$/, 'Use 3–50 letters, numbers or underscores.'),
  dateOfBirth: z.iso.date({ error: 'Enter a valid date of birth.' }),
  nationality: z.string().trim().min(1, 'Enter your nationality.').max(100, 'Use 100 characters or fewer.'),
  avatar: z.string().trim().max(500, 'Use a URL with 500 characters or fewer.')
    .refine((value) => !value || (/^https?:\/\/\S+$/i.test(value) && imageUrl.safeParse(value).success),
      'Enter a valid HTTP or HTTPS image URL.'),
  bio: z.string().trim(),
}).transform(({ avatar, bio, ...required }): CreateUser => ({
  ...required,
  ...(avatar ? { avatar } : {}),
  ...(bio ? { bio } : {}),
}));
