// ============================================================
// NikNote — how it works
//
// Three steps, each one a route the visitor can take right now. The art
// is the same illustration set, cropped to the part of the story that
// step tells.
// ============================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { ArtExport, ArtWorkspace, ArtHandwriting } from './art';

const STEPS = [
  {
    n: 'Step 1',
    title: 'Capture the idea',
    body: 'Type or paste text in the editor. Hindi, English and Hinglish all work, and a page can run to several sheets.',
    art: <ArtHandwriting />,
    link: { to: '/editor/new', label: 'Start a page' },
  },
  {
    n: 'Step 2',
    title: 'Make it yours',
    body: 'Choose a handwriting style, an ink and a paper stock. Adjust size and spacing until the page looks like your notebook.',
    art: <ArtWorkspace />,
    link: { to: '#playground', label: 'Try it in the playground' },
  },
  {
    n: 'Step 3',
    title: 'Study or send it out',
    body: 'Export a print-ready PDF or image, turn the notes into flashcards, or keep revising in the app.',
    art: <ArtExport />,
    link: { to: '/flashcards', label: 'See study tools' },
  },
];

export const HowItWorks: React.FC = () => (
  <section id="product" className="nks-section" aria-labelledby="nks-how-heading" style={{ scrollMarginTop: 80 }}>
    <div className="nks-container">
      <div style={{ maxWidth: 600, marginBottom: 28 }}>
        <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />How it works</p>
        <h2 id="nks-how-heading" className="nks-h2" style={{ marginTop: 10 }}>
          Three steps, <span className="nks-marker" data-reveal="in">no learning curve</span>.
        </h2>
      </div>

      <ol className="nks-steps" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {STEPS.map((step) => (
          <li key={step.n} className="nks-step nks-reveal">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span className="nks-step-number">{step.n}</span>
              <div data-step-art aria-hidden style={{ width: 78, opacity: 0.95 }}>{step.art}</div>
            </div>
            <h3 className="nks-h3">{step.title}</h3>
            <p className="nks-body" style={{ margin: 0 }}>{step.body}</p>
            {step.link.to.startsWith('#') ? (
              <a href={step.link.to} className="nks-underline" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--nks-text-blue)' }}>
                {step.link.label} →
              </a>
            ) : (
              <Link to={step.link.to} className="nks-underline" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--nks-text-blue)' }}>
                {step.link.label} →
              </Link>
            )}
          </li>
        ))}
      </ol>
    </div>
  </section>
);
