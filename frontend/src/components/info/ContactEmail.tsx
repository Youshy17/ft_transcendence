import { CONTACT_EMAIL, contactMailto } from '../../contact';

// The team's email address, as a link that opens the visitor's mail app.
export function ContactEmail({ className, subject }: { className?: string; subject?: string }) {
  return <a className={className} href={contactMailto(subject)}>{CONTACT_EMAIL}</a>;
}
