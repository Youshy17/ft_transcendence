import { Link } from 'react-router';
import { ContactEmail } from '../../components/info/ContactEmail';
import { LegalPage } from '../../components/info/InfoLayout';
import type { LegalSection } from '../../components/info/InfoLayout';

const sections: LegalSection[] = [
  {
    id: 'agreement',
    title: 'Agreeing to these terms',
    body: (
      <>
        <p>These terms apply to everyone who uses PITCH, with or without an account. By creating an account or using the site, you agree to them. If you don’t agree, please don’t use PITCH.</p>
        <p>PITCH is free. It is built as the ft_transcendence student project.</p>
      </>
    ),
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <ul>
        <li>Give true information about yourself, and keep it up to date.</li>
        <li>One account per person. You must be at least 12 years old.</li>
        <li>Keep your password secret. You are responsible for what happens with your account. If you think someone else used it, change your password and log out everywhere in <Link to="/account/settings">Settings</Link>.</li>
      </ul>
    ),
  },
  {
    id: 'tournaments',
    title: 'Teams and tournaments',
    body: (
      <ul>
        <li>Join only the tournaments you can play in: each one sets who can play (men, women or mixed) and how many players a team needs.</li>
        <li>A team’s leader manages its players. The organizer of a tournament accepts or refuses the teams that register.</li>
        <li>Turn up for your matches. If you can’t, tell your team’s leader as early as you can.</li>
      </ul>
    ),
  },
  {
    id: 'organizers',
    title: 'Organizers and moderators',
    body: (
      <>
        <p>Administrators give the organizer role to people who ask for it by email, at <ContactEmail subject="Organizer role request" />. Organizers, and the moderators who help them, agree to:</p>
        <ul>
          <li>run their tournaments fairly and treat every team the same way;</li>
          <li>record lineups, goals, cards and results truthfully, as they happened;</li>
          <li>be responsible for real-world matters, such as the pitch, the schedule and the safety of the players.</li>
        </ul>
        <p>Administrators can correct a tournament, or take the role back, if these rules are broken.</p>
      </>
    ),
  },
  {
    id: 'fair-play',
    title: 'Fair play',
    body: (
      <>
        <p>Treat other people with respect. On PITCH, you may not:</p>
        <ul>
          <li>harass, threaten or insult anyone, or post hateful content;</li>
          <li>pretend to be someone else, or create fake accounts or teams;</li>
          <li>record false results or cheat in any other way;</li>
          <li>use offensive names, pictures or team logos;</li>
          <li>attack the site, try to get into accounts that aren’t yours, or overload PITCH with automated requests.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'content',
    title: 'Your content',
    body: (
      <>
        <p>What you add stays yours: your profile, your picture, your team’s name and logo. You allow PITCH to show it on the site, which it needs to do to work.</p>
        <p>Only upload what you have the right to use. We may remove content that breaks these terms.</p>
      </>
    ),
  },
  {
    id: 'suspension',
    title: 'Suspension',
    body: <p>Administrators may disable an account, or remove a team or content, that breaks these terms. If you think it was a mistake, write to us at <ContactEmail />.</p>,
  },
  {
    id: 'service',
    title: 'The service',
    body: (
      <>
        <p>PITCH is provided as it is. We work to keep it running and your data safe, but we can’t promise it will always be available or free of errors.</p>
        <p>We may change features, pause the site for maintenance, or stop it. Keep your own copy of anything important to you.</p>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Responsibility',
    body: <p>As far as the law allows, PITCH is not responsible for indirect losses, or for what happens at real-world matches arranged through the site. The organizer of a tournament is responsible for how it takes place.</p>,
  },
  {
    id: 'privacy',
    title: 'Privacy',
    body: <p>How we handle your data is explained in the <Link to="/privacy">Privacy Policy</Link>, which is part of these terms.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: <p>When these terms change, the date at the top changes too. Important changes are announced on the site before they apply. Using PITCH after a change means you accept the new terms.</p>,
  },
  {
    id: 'contact',
    title: 'Contact',
    body: <p>Questions about these terms? Write to us at <ContactEmail />.</p>,
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of service"
      intro="The rules for using PITCH: your account, fair play in tournaments, and what we can and can’t promise."
      updated="2026-12-25"
      summary={[
        'Use your real details, one account per person, from the age of 12.',
        'Play fair and be respectful: no fake results, accounts or offensive content.',
        'Organizers run their tournaments fairly and record the results truthfully.',
        'What you add stays yours. PITCH is free and provided as it is.',
      ]}
      sections={sections}
    />
  );
}
