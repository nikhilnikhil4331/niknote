// ============================================================
// NikNote — signature hero
//
// Three lines, one marker annotation, one real product illustration.
// The second line rotates through the editor's own handwriting classes,
// so "living typography" is a demonstration of the product, not a
// decoration — and it pauses when the reader prefers reduced motion.
// ============================================================

import React, { useEffect, useState } from 'react';
import { HeroArt, DoodleArrow } from './art';
import { siteHandwritingStyles } from '@/design-system/niknote';

export const SiteHero: React.FC<{ onStart: () => void }> = ({ onStart }) => {
  const [styleIndex, setStyleIndex] = useState(0);
  const [motionOk, setMotionOk] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    setMotionOk(!mq?.matches);
    if (!mq) return;
    const onChange = () => setMotionOk(!mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!motionOk) return;
    const id = window.setInterval(() => {
      setStyleIndex((index) => (index + 1) % siteHandwritingStyles.length);
    }, 2600);
    return () => window.clearInterval(id);
  }, [motionOk]);

  const style = siteHandwritingStyles[styleIndex];

  return (
    <section className="nks-section" style={{ paddingTop: 8 }} aria-labelledby="nks-hero-heading">
      <div className="nks-hero-env" aria-hidden>
        <span className="nks-glow nks-glow--blue" />
        <span className="nks-glow nks-glow--coral" />
        <span className="nks-glow nks-glow--yellow" />
      </div>

      <div className="nks-container">
        <div className="nks-hero">
          <div className="nks-hero-copy">
            <p className="nks-eyebrow">
              <span className="nks-eyebrow-dot" aria-hidden />
              A calmer workspace for your everyday
            </p>

            {/* Lead with the whole product: daily planning and personal growth.
                The changing type keeps the distinctive handwriting craft visible
                as one NikNote tool, not the product's entire identity. */}
            <h1 id="nks-hero-heading" className="nks-display" style={{ marginTop: 18 }}>
              Make time.
              <br />
              <span className={`nks-living-type ${style.className}`}>Build habits.</span>
              <br />
              Keep your <span className="nks-marker" data-reveal="in">ideas</span>.
            </h1>

            <p className="nks-lead" style={{ marginTop: 22 }}>
              Plan your day, grow routines, focus on what matters, and keep notes and
              money goals together. NikNote brings everyday productivity into one calm workspace.
            </p>

            <div className="nks-hero-actions">
              <button type="button" className="nks-btn nks-btn--primary" onClick={onStart}>
                Start writing — free
                <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden focusable={false}>
                  <path d="M4 10 H16 M11 5 L16 10 L11 15" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <a href="#features" className="nks-btn nks-btn--ghost">
                Explore the workspace
              </a>
            </div>

            <p className="nks-small" style={{ marginTop: 14 }}>
              Start in your browser, then add NikNote to your phone or desktop. Notes,
              routines, focus tools and trackers work together.
            </p>

            <dl className="nks-hero-stats">
              <div className="nks-hero-stat">
                <dt className="sr-only">Plan</dt>
                <dd style={{ margin: 0 }}><b>Plan</b><span>tasks & calendar</span></dd>
              </div>
              <div className="nks-hero-stat">
                <dt className="sr-only">Grow</dt>
                <dd style={{ margin: 0 }}><b>Grow</b><span>habits & wellness</span></dd>
              </div>
              <div className="nks-hero-stat">
                <dt className="sr-only">Focus</dt>
                <dd style={{ margin: 0 }}><b>Focus</b><span>time & attention</span></dd>
              </div>
              <div className="nks-hero-stat">
                <dt className="sr-only">Create</dt>
                <dd style={{ margin: 0 }}><b>Create</b><span>notes & ideas</span></dd>
              </div>
            </dl>
          </div>

          <div style={{ position: 'relative', maxWidth: 520, justifySelf: 'center', width: '100%' }}>
            <HeroArt
              className="nks-hero-art"
              title="A NikNote page with handwriting, a pen nib and the compass star"
              width="100%"
              height="100%"
            />
            <div
              aria-hidden
              style={{ position: 'absolute', left: '-3%', bottom: '16%', width: 92, opacity: 0.9, color: 'var(--nks-blue)' }}
            >
              <DoodleArrow />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
