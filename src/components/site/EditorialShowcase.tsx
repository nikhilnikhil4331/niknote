// ============================================================
// NikNote — editorial showcase (Reference B)
//
// Hard-outlined paper cards with a solid offset shadow, an index in the
// corner, and one original vector drawing each. These are the section
// that should still read as NikNote if the logo were covered up.
// ============================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { featureArt, DoodleSquiggle, CompassStar } from './art';

interface EditCard {
  index: string;
  title: string;
  body: string;
  art: keyof typeof featureArt;
  link: { to: string; label: string } | null;
}

const CARDS: EditCard[] = [
  {
    index: '01',
    title: 'Write like you',
    body: 'Pick a hand, an ink and a page. The preview updates as you type, so the page in your head is the page you export.',
    art: 'handwriting',
    link: { to: '/editor/new', label: 'Open the editor' },
  },
  {
    index: '02',
    title: 'A teacher on call',
    body: 'Explanations in plain Hindi or English, then straight into a page you can revise from at midnight.',
    art: 'teacher',
    link: { to: '/ai', label: 'Meet NikAI' },
  },
  {
    index: '03',
    title: 'Paper that fits the work',
    body: 'Ruled for essays, graph for chemistry, legal pads for rough work — every stock is printed, not simulated.',
    art: 'pdf',
    link: { to: '/templates', label: 'Browse templates' },
  },
  {
    index: '04',
    title: 'Revise, don’t reread',
    body: 'Turn notes into flashcards and quick quizzes, then track the streak that keeps the habit alive.',
    art: 'flashcards',
    link: { to: '/flashcards', label: 'Make a flashcard set' },
  },
];

export const EditorialShowcase: React.FC = () => (
  <section className="nks-section" aria-labelledby="nks-editorial-heading" style={{ background: 'var(--nks-bg-sunken)' }}>
    <div className="nks-container">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 30 }}>
        <div style={{ maxWidth: 560 }}>
          <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />The NikNote way</p>
          <h2 id="nks-editorial-heading" className="nks-h2" style={{ marginTop: 10 }}>
            Notes that look <span className="nks-marker" data-reveal="in">handmade</span>, tools that keep up.
          </h2>
        </div>
        <div aria-hidden style={{ width: 120, color: 'var(--nks-marker)' }}>
          <DoodleSquiggle />
        </div>
      </div>

      <div className="nks-showcase">
        {CARDS.map((card) => {
          const Art = featureArt[card.art];
          return (
            <article key={card.index} className="nks-edit-card nks-reveal">
              <span className="nks-edit-index" aria-hidden>{card.index}</span>
              <div className="nks-edit-art" aria-hidden>
                <Art />
              </div>
              <h3 className="nks-edit-title">{card.title}</h3>
              <p className="nks-edit-body">{card.body}</p>
              {card.link && (
                <Link
                  to={card.link.to}
                  style={{ marginTop: 'auto', fontSize: '0.83rem', fontWeight: 600, color: 'var(--nks-text-blue)' }}
                  className="nks-underline"
                >
                  {card.link.label} →
                </Link>
              )}
            </article>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 26,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
          paddingTop: 18,
          borderTop: '1px dashed var(--nks-border-strong)',
        }}
      >
        <CompassStar width={26} height={26} title="NikNote compass star" />
        <p className="nks-small" style={{ margin: 0, maxWidth: '62ch' }}>
          The compass star, the yellow marker and the coral disc are the same marks as the
          NikNote logo. They are used across the app so the notebook stays recognisable
          once the logo scrolls out of view.
        </p>
      </div>
    </div>
  </section>
);
