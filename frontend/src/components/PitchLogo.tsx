import { Link } from 'react-router';

type PitchLogoProps = { href: string; showPitch?: boolean; clientSide?: boolean };

export function PitchLogo({ href, showPitch = true, clientSide = false }: PitchLogoProps) {
  const mark = (
    <>
      {showPitch && (
        <svg viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor">
          <rect x="1" y="3" width="26" height="22" rx="2" strokeWidth="1.8" />
          <path d="M14 3V25M1 8H6V20H1M27 8H22V20H27" strokeWidth="1.5" />
          <circle cx="14" cy="14" r="5" strokeWidth="1.5" />
        </svg>
      )}
      <span>PITCH<span className="logo-period">.</span></span>
    </>
  );
  const linkProps = { className: 'logo', 'aria-label': 'PITCH home' };

  return clientSide ? (
    <Link {...linkProps} to={href}>{mark}</Link>
  ) : (
    <a {...linkProps} href={href}>{mark}</a>
  );
}
