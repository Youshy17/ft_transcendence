type PitchLogoProps = { showPitch?: boolean };

export function PitchLogo({ showPitch = true }: PitchLogoProps) {
  return (
    <a className="logo" href="#top" aria-label="PITCH home">
      {showPitch && (
        <svg viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor">
          <rect x="1" y="3" width="26" height="22" rx="2" strokeWidth="1.8" />
          <path d="M14 3V25M1 8H6V20H1M27 8H22V20H27" strokeWidth="1.5" />
          <circle cx="14" cy="14" r="5" strokeWidth="1.5" />
        </svg>
      )}
      <span>PITCH<span className="logo-period">.</span></span>
    </a>
  );
}
