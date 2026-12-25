import { Link } from 'react-router';
import { LegalPage } from '../../components/info/InfoLayout';
import type { LegalSection } from '../../components/info/InfoLayout';

const sections: LegalSection[] = [
  {
    id: 'who',
    title: 'Who we are',
    body: (
      <>
        <p>PITCH is a football tournament platform, built as the ft_transcendence student project. Players build teams and enter tournaments, organizers run them, and everyone can follow the matches.</p>
        <p>This policy explains which personal data PITCH keeps, why, who can see it, and what you can do about it. For any question, use the <Link to="/contact">Contact page</Link>.</p>
      </>
    ),
  },
  {
    id: 'data',
    title: 'What we collect',
    body: (
      <ul>
        <li><strong>Account:</strong> your email address and your password. The password is only kept as a secure hash, so nobody can read it. If you sign in with Google, we receive your Google account’s email address.</li>
        <li><strong>Two-factor sign-in:</strong> if you turn it on, we email you a 6-digit code when you log in. Only a hash of the code is kept, for a few minutes.</li>
        <li><strong>Profile:</strong> first and last name, username, date of birth, nationality, and the bio and picture you choose to add.</li>
        <li><strong>Player profile:</strong> your position, preferred foot, height, shirt number and gender. Gender decides which men’s, women’s or mixed tournaments you can join.</li>
        <li><strong>Football activity:</strong> your teams, the tournaments you join or organize, match lineups, goals, assists, cards and substitutions, and the statistics worked out from them.</li>
        <li><strong>Friends:</strong> your friends, the friend requests you send or receive, and whether you are online.</li>
        <li><strong>Notifications</strong> we show you in the app, such as an invitation to a team or a new lineup.</li>
        <li><strong>Organizer requests:</strong> the name, email address and motivation letter you send when you ask for the organizer role.</li>
        <li><strong>Technical logs:</strong> the services record requests and errors, to keep PITCH secure and fix problems. Passwords, tokens and cookies are removed from these logs.</li>
      </ul>
    ),
  },
  {
    id: 'use',
    title: 'Why we use it',
    body: (
      <>
        <ul>
          <li>To create your account, log you in and keep your session safe.</li>
          <li>To run the platform: show tournaments, teams, fixtures, live scores, standings and statistics.</li>
          <li>To check who may join a tournament, for example a women’s tournament or a team size limit.</li>
          <li>To send the emails your account needs: the code that confirms your email address, and two-factor codes.</li>
          <li>To protect PITCH against abuse, such as too many attempts to log in.</li>
        </ul>
        <p>We do not send newsletters or advertising, and we do not use your data to profile you.</p>
      </>
    ),
  },
  {
    id: 'public',
    title: 'What others can see',
    body: (
      <>
        <p><strong>Public, even to visitors without an account:</strong> your name, username, nationality, profile picture and bio, your teams, the matches you play in, and your goals, assists, cards and other statistics.</p>
        <p><strong>Never public:</strong> your email address, date of birth, password, notifications and friend requests.</p>
        <p>Your friends can see when you are online. Administrators can see your email address and roles, to manage accounts. Organizers see the players of the teams in their tournaments.</p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies and browser storage',
    body: (
      <>
        <p>PITCH uses one essential cookie that keeps you logged in. Scripts can’t read it, and it is only sent over a secure connection. During a Google sign-in, a second cookie lasts a few minutes.</p>
        <p>Your browser also remembers a few settings on your device, such as whether the menu is folded, or the half-time of a match on the organizer’s screen.</p>
        <p>There are no advertising, analytics or tracking cookies. That is why PITCH doesn’t show a cookie banner.</p>
      </>
    ),
  },
  {
    id: 'sharing',
    title: 'Sharing',
    body: (
      <>
        <p>We never sell or rent your data. It stays on the servers that run PITCH. Only two outside services are involved:</p>
        <ul>
          <li><strong>Google,</strong> only if you choose to sign in with Google.</li>
          <li><strong>The email service</strong> that delivers your confirmation and two-factor codes.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'retention',
    title: 'How long we keep it',
    body: (
      <ul>
        <li>Your account and profile stay as long as you keep them.</li>
        <li>You can delete your profile at any time in <Link to="/account/settings">Settings</Link>. It then disappears from the site. Your login stays, so you can create a new profile later.</li>
        <li>Results of matches already played stay part of the tournament’s record.</li>
        <li>Technical logs are deleted after 14 days.</li>
      </ul>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: (
      <>
        <p>You can see and correct your profile in <Link to="/account/settings">Settings</Link>, and delete it there too. To ask for anything else, use the <Link to="/contact">Contact page</Link>.</p>
        <p>If you live in the European Union or the United Kingdom, the GDPR gives you the right to access, correct, delete and move your data, to limit or object to how it is used, and to complain to your data protection authority.</p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <ul>
        <li>Every page and request uses an encrypted connection (HTTPS).</li>
        <li>Passwords and codes are stored as hashes, never as text.</li>
        <li>You can turn on two-factor sign-in, and log out of every device at once, in Settings.</li>
      </ul>
    ),
  },
  {
    id: 'age',
    title: 'Age',
    body: <p>You must be at least 12 years old to create a profile, and the sign-up form checks your date of birth. If the law where you live asks for a parent’s permission at your age, please get it first.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>When this policy changes, the date at the top changes too. Important changes are announced on the site before they apply.</p>,
  },
  {
    id: 'contact',
    title: 'Contact',
    body: <p>Questions about your data? Write to us through the <Link to="/contact">Contact page</Link>. You can also read our <Link to="/terms">Terms of Service</Link>.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy policy"
      intro="What PITCH keeps about you, why, and what you can do about it, in plain words."
      updated="2026-12-25"
      summary={[
        'We keep only what the platform needs: your account, your profile and your football activity.',
        'Your name, nationality, teams and statistics are public. Your email address and date of birth never are.',
        'No ads, no tracking cookies, and we never sell your data.',
        'You can correct or delete your profile in Settings at any time.',
      ]}
      sections={sections}
    />
  );
}
