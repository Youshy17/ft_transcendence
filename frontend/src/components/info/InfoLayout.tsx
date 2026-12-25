import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import '../matches/matches.css';
import './info.css';

// The dark band at the top of the information pages, like the Tournaments and Matches pages.
export function InfoBand({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <section className="match-band" aria-labelledby="info-title">
      <div className="wrap match-band-inner">
        <div className="info-band-heading">
          <p className="info-eyebrow">{eyebrow}</p>
          <h1 id="info-title">{title}</h1>
          {children}
        </div>
      </div>
    </section>
  );
}

export type LegalSection = { id: string; title: string; body: ReactNode };

// A long document: the key points first, then numbered sections, with a list to jump to each one.
export function LegalPage({ eyebrow, title, intro, updated, summary, sections }: {
  eyebrow: string;
  title: string;
  intro: string;
  updated: string;
  summary: readonly string[];
  sections: readonly LegalSection[];
}) {
  const contents = (
    <ol>
      {sections.map((section, index) => <li key={section.id}><a href={`#${section.id}`}><span>{index + 1}.</span> {section.title}</a></li>)}
    </ol>
  );

  return (
    <div className="matches-page info-page">
      <InfoBand eyebrow={eyebrow} title={title}>
        <p>{intro}</p>
        <p className="info-updated">Last updated <time dateTime={updated}>{new Date(`${updated}T12:00:00`).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}</time></p>
      </InfoBand>
      <div className="wrap info-legal">
        <nav className="info-toc" aria-label="Sections">
          <h2>On this page</h2>
          {contents}
        </nav>
        {/* on a phone the list folds away, so the text starts right under the title */}
        <details className="info-toc-phone">
          <summary>On this page <span>{sections.length} sections</span><ChevronDown size={18} aria-hidden="true" /></summary>
          <nav aria-label="Sections" onClick={(event) => {
            if ((event.target as HTMLElement).closest('a')) event.currentTarget.closest('details')?.removeAttribute('open');
          }}>
            {contents}
          </nav>
        </details>
        <article className="info-article">
          <section className="info-summary" aria-labelledby="summary-title">
            <h2 id="summary-title">The short version</h2>
            <ul>{summary.map((point) => <li key={point}><Check size={18} aria-hidden="true" />{point}</li>)}</ul>
          </section>
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} className="info-section" aria-labelledby={`${section.id}-title`}>
              <h2 id={`${section.id}-title`}><span className="info-num">{index + 1}</span>{section.title}</h2>
              {section.body}
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
