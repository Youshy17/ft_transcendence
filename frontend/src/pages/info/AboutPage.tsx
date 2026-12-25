import { CalendarCheck, Radio, Trophy, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { ContactEmail } from '../../components/info/ContactEmail';
import { InfoBand } from '../../components/info/InfoLayout';
import { useSession } from '../../session/sessionContext';

const features: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Users, title: 'Build your team', text: 'Create a team, invite your friends, choose a captain and get ready for the next competition.' },
  { icon: Trophy, title: 'Enter tournaments', text: 'Leagues where everyone plays everyone, or knockouts where only the winner goes on. For men, women or everybody.' },
  { icon: Radio, title: 'Follow every match', text: 'Live scores, goals, cards and substitutions as they happen, then the table, the bracket and the top scorers.' },
  { icon: CalendarCheck, title: 'Organize your own', text: 'Organizers create a tournament in four steps, accept the teams, set the dates and run each match from one screen.' },
];

export default function AboutPage() {
  const { auth } = useSession();
  const signedIn = auth.status === 'authenticated';

  return (
    <div className="matches-page info-page">
      <InfoBand eyebrow="About" title="About PITCH">
        <p>PITCH brings football communities together. Build a team, enter a tournament and follow every match, from the first whistle to the final.</p>
      </InfoBand>
      <div className="wrap info-body">
        <section aria-labelledby="features-title">
          <h2 id="features-title" className="info-heading">What you can do</h2>
          <ul className="info-cards" role="list">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="info-card">
                <span className="info-icon"><Icon size={22} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how-title">
          <h2 id="how-title" className="info-heading">How it works</h2>
          <ol className="info-steps">
            <li><strong>Create your account</strong>Then fill in your player profile: position, preferred foot, shirt number.</li>
            <li><strong>Join a tournament</strong>Create a team, or ask to join one, while registration is open.</li>
            <li><strong>Play and follow</strong>Your matches, results and statistics update live for everyone.</li>
          </ol>
        </section>

        <section aria-labelledby="team-title" className="info-card">
          <h2 id="team-title" className="info-heading !mb-0">Who is behind it</h2>
          <p>PITCH is the ft_transcendence project: a team of students building a complete web platform together, with separate services for accounts, competitions, matches, statistics and notifications, live updates, and a strong focus on security and accessibility.</p>
          <p>Have an idea or found a problem? Write to us at <ContactEmail className="info-link wrap-anywhere" />.</p>
        </section>

        <section className="info-callout" aria-labelledby="ready-title">
          <div>
            <h2 id="ready-title">Ready to play?</h2>
            <p>Find a tournament near you, or start your own.</p>
          </div>
          <div className="info-actions">
            <Link className="button button--lime" to="/tournaments">Browse tournaments</Link>
            {signedIn
              ? <Link className="button button--outline" to="/account">Go to your dashboard</Link>
              : <Link className="button button--outline" to="/register">Create an account</Link>}
          </div>
        </section>
      </div>
    </div>
  );
}
