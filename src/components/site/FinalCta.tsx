// ============================================================
// NikNote — final call to action + footer
//
// One last honest invitation, drawn with the same marks as the hero, and
// a footer that keeps every legal/support/account destination the old
// landing page offered.
// ============================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { brandAssets, CompassStar, DoodleArrow, DoodleCircle } from './art';
import { SIGNUP_ENABLED } from '@/config/features';

export const FinalCta: React.FC<{ onStart: () => void }> = ({ onStart }) => (
  <section className="nks-section" aria-labelledby="nks-final-heading">
    <div className="nks-container">
      <div className="nks-final-cta">
        <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1, overflow: 'hidden' }}>
          <span className="nks-glow nks-glow--yellow" style={{ left: '-10%', bottom: '-30%', top: 'auto', right: 'auto' }} />
          <span className="nks-glow nks-glow--blue" style={{ right: '-12%', top: '-30%' }} />
          <span style={{ position: 'absolute', width: 70, right: 40, bottom: 28, opacity: 0.85, color: 'var(--nks-blue)' }}>
            <DoodleArrow flip />
          </span>
          <span style={{ position: 'absolute', width: 54, left: 34, top: 30, opacity: 0.5 }}>
            <DoodleCircle />
          </span>
        </div>

        <CompassStar width={40} height={40} className="nks-star" title="NikNote compass star" />
        <h2 id="nks-final-heading" className="nks-h2" style={{ marginTop: 14 }}>
          Your notebook is one page away.
        </h2>
        <p className="nks-lead" style={{ margin: '14px auto 0', textAlign: 'center' }}>
          Type a paragraph, choose a hand and see it on paper. No card, no sign-up wall.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 26 }}>
          <button type="button" className="nks-btn nks-btn--primary" onClick={onStart}>
            Start writing — free
          </button>
          <a href="#playground" className="nks-btn nks-btn--ghost">
            Play with the paper first
          </a>
        </div>
        <p className="nks-small" style={{ marginTop: 16 }}>
          Free forever for handwriting, papers, inks, export and study tools.
        </p>
      </div>
    </div>
  </section>
);

const FOOTER_GROUPS: { title: string; links: { label: string; to: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Handwriting editor', to: '/editor/new' },
      { label: 'Notes workspace', to: '/home' },
      { label: 'NikAI study assistant', to: '/ai' },
      { label: 'PDF studio', to: '/pdf-editor' },
      { label: 'PDF tools', to: '/pdf-tools' },
      { label: 'Flashcards', to: '/flashcards' },
      { label: 'Scan notes (OCR)', to: '/scan-notes' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { label: 'Blog', to: '/blog' },
      { label: 'Product handbook', to: '/handbook' },
      { label: 'Templates', to: '/templates' },
      { label: 'Pricing', to: '/upgrade' },
      { label: 'For schools', to: '/schools' },
      { label: 'Feedback', to: '/feedback' },
    ],
  },
  {
    title: 'Account & legal',
    links: [
      ...(SIGNUP_ENABLED ? [{ label: 'Sign in', to: '/login' }] : []),
      { label: 'Your account', to: '/account' },
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Terms of use', to: '/terms' },
      { label: 'Refund policy', to: '/refunds' },
    ],
  },
];

export const SiteFooter: React.FC = () => (
  <footer className="nks-footer" id="nks-footer">
    <div className="nks-container">
      <div className="nks-footer-grid">
        <div>
          <Link to="/" className="nks-brand" aria-label="NikNote home">
            <img src={brandAssets.logo} alt="" width={132} height={36} loading="lazy" decoding="async" />
          </Link>
          <p className="nks-small" style={{ marginTop: 12, maxWidth: '34ch' }}>
            A handwriting-style notes editor and study workspace, built by an independent
            developer in India.
          </p>
          <p className="nks-small" style={{ marginTop: 12 }}>
            <a href="mailto:support@niknote.online" className="nks-underline">support@niknote.online</a>
          </p>
        </div>

        {FOOTER_GROUPS.map((group) => (
          <nav className="nks-footer-col" key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {group.links.map((link) => (
                <li key={link.to + link.label}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="nks-footer-bottom">
        <span>© {new Date().getFullYear()} NikNote · Made in India</span>
        <span>
          Designed and built by Nikhil Jatav · <Link to="/privacy" className="nks-underline">Privacy</Link> ·{' '}
          <Link to="/terms" className="nks-underline">Terms</Link> ·{' '}
          {/* The design-delivery capture set, packaged at build time. */}
          <a href="/downloads/niknote-screenshots.zip" download className="nks-underline">
            Screenshots (ZIP)
          </a>
        </span>
      </div>
    </div>
  </footer>
);
