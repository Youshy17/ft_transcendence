// Where visitors write to the PITCH team: questions, problems, or asking for the organizer role.
export const CONTACT_EMAIL = 'transcendence.1337s@gmail.com';

export const contactMailto = (subject?: string) =>
  `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
