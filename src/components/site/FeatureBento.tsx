// ============================================================
// NikNote — premium bento feature grid
//
// Asymmetric on purpose: the handwriting engine gets the large cell
// because it is the reason people arrive; study tools get the wide cell
// because they are the reason people stay. Every claim maps to a route
// that exists in App.tsx.
// ============================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { featureArt, CheckMark } from './art';
import { siteHandwritingStyles, sitePapers, siteInks } from '@/design-system/niknote';

const SPECIMEN_STYLES = [siteHandwritingStyles[0], siteHandwritingStyles[1], siteHandwritingStyles[5], siteHandwritingStyles[6]];

export const FeatureBento: React.FC = () => (
  <section id="features" className="nks-section" aria-labelledby="nks-features-heading" style={{ scrollMarginTop: 80 }}>
    <div className="nks-container">
      <div style={{ maxWidth: 620, marginBottom: 28 }}>
        <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />What ships today</p>
        <h2 id="nks-features-heading" className="nks-h2" style={{ marginTop: 10 }}>
          One notebook. <span className="nks-marker" data-reveal="in">Real tools.</span>
        </h2>
        <p className="nks-lead" style={{ marginTop: 12 }}>
          Every card below opens a feature that already works in NikNote — no roadmap
          tiles, no placeholders.
        </p>
      </div>

      <div className="nks-bento">
        {/* A — handwriting engine */}
        <article className="nks-bento-card nks-bento-a nks-lift nks-reveal" data-tone="yellow" aria-labelledby="nks-bento-handwriting">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span className="nks-tag nks-tag--yellow">Handwriting engine</span>
            <span className="nks-mono" style={{ color: 'var(--nks-text-muted)' }}>01</span>
          </div>
          <h3 className="nks-bento-title" id="nks-bento-handwriting">16+ handwriting styles</h3>
          <p className="nks-bento-body">
            Sixteen real writing families, from quick class jottings to formal cursive.
            Adjust size, spacing, slant and paper so a page reads like your notebook.
          </p>

          <div className="nks-paper-strip" aria-hidden>
            {sitePapers.map((paper) => (
              <span key={paper.value} className={`nks-paper-chip ${paper.className}`}>
                <span>{paper.label}</span>
              </span>
            ))}
          </div>

          <div className="nks-specimen" aria-hidden>
            {SPECIMEN_STYLES.map((style, index) => (
              <div className="nks-specimen-line" key={style.value}>
                <span className={`${style.className} nks-specimen-hand ${index % 2 ? 'nks-specimen-hand--blue' : ''}`}>
                  {style.note}
                </span>
                <small>{style.label}</small>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            <span className="nks-tag">{sitePapers.length} papers in the demo</span>
            <span className="nks-tag">{siteInks.length} inks</span>
            <span className="nks-tag">A4 export</span>
          </div>
        </article>

        {/* B — NikAI */}
        <article className="nks-bento-card nks-bento-b nks-lift nks-reveal" data-tone="blue" aria-labelledby="nks-bento-nikai">
          <span className="nks-tag nks-tag--blue">Assistant</span>
          <div className="nks-bento-art" style={{ width: 76 }}>
            <featureArt.nikai title="NikAI chat illustration" />
          </div>
          <h3 className="nks-bento-title" id="nks-bento-nikai">NikAI chat</h3>
          <p className="nks-bento-body">
            Ask in Hindi, English or Hinglish and get structured notes, quizzes and
            flashcards you can carry into the editor.
          </p>
          <Link to="/ai" className="nks-underline" style={{ alignSelf: 'flex-start', fontSize: '0.82rem', color: 'var(--nks-text-blue)', fontWeight: 600 }}>
            Open NikAI
          </Link>
        </article>

        {/* C — PDF studio */}
        <article className="nks-bento-card nks-bento-c nks-lift nks-reveal" data-tone="coral" aria-labelledby="nks-bento-pdf">
          <span className="nks-tag nks-tag--coral">Documents</span>
          <div className="nks-bento-art" style={{ width: 72 }}>
            <featureArt.pdf title="PDF studio illustration" />
          </div>
          <h3 className="nks-bento-title" id="nks-bento-pdf">PDF studio</h3>
          <p className="nks-bento-body">
            Annotate PDFs, highlight text and fill in answers in the browser, then
            export the marked copy.
          </p>
          <Link to="/pdf-editor" className="nks-underline" style={{ alignSelf: 'flex-start', fontSize: '0.82rem', color: 'var(--nks-text-blue)', fontWeight: 600 }}>
            Open PDF studio
          </Link>
        </article>

        {/* D — study tools wide */}
        <article className="nks-bento-card nks-bento-d nks-lift nks-reveal" aria-labelledby="nks-bento-study">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <h3 className="nks-bento-title" id="nks-bento-study">Flashcards, quizzes and a study assistant</h3>
              <p className="nks-bento-body" style={{ marginTop: 4, maxWidth: '48ch' }}>
                Build active-recall cards from a topic, run a quick quiz before an exam,
                and keep a habit streak while you revise.
              </p>
            </div>
            <div style={{ width: 90, flex: 'none' }} aria-hidden>
              <featureArt.flashcards />
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Link to="/flashcards" className="nks-btn nks-btn--ghost nks-btn--sm">Flashcards</Link>
            <Link to="/ai" className="nks-btn nks-btn--ghost nks-btn--sm">Study assistant</Link>
            <Link to="/habit" className="nks-btn nks-btn--ghost nks-btn--sm">Habit tracker</Link>
          </div>
        </article>

        {/* E — AI teacher */}
        <article className="nks-bento-card nks-bento-e nks-lift nks-reveal" aria-labelledby="nks-bento-teacher">
          <div className="nks-bento-art" style={{ width: 68 }}>
            <featureArt.teacher title="AI teacher illustration" />
          </div>
          <h3 className="nks-bento-title" id="nks-bento-teacher">AI teacher</h3>
          <p className="nks-bento-body">
            Ask for an explanation of a chapter and get one you can paste straight into
            a handwriting page.
          </p>
        </article>

        {/* F — export */}
        <article className="nks-bento-card nks-bento-f nks-lift nks-reveal" data-tone="blue" aria-labelledby="nks-bento-export">
          <div className="nks-bento-art" style={{ width: 72 }}>
            <featureArt.export title="Export illustration" />
          </div>
          <h3 className="nks-bento-title" id="nks-bento-export">Print-ready export</h3>
          <p className="nks-bento-body">
            PDF or PNG at about 300 DPI on desktop, straight from the browser. Your file
            never leaves the device for the export itself.
          </p>
        </article>

        {/* G — workspace */}
        <article className="nks-bento-card nks-bento-g nks-lift nks-reveal" aria-labelledby="nks-bento-workspace">
          <div className="nks-bento-art" style={{ width: 70 }}>
            <featureArt.workspace title="Notes workspace illustration" />
          </div>
          <h3 className="nks-bento-title" id="nks-bento-workspace">A workspace for every page</h3>
          <p className="nks-bento-body">
            Notes, tasks, templates and folders live together, online or offline in the
            installed app.
          </p>
        </article>

        {/* H — scan notes */}
        <article className="nks-bento-card nks-bento-h nks-lift nks-reveal" aria-labelledby="nks-bento-scan">
          <div className="nks-bento-art" style={{ width: 66 }}>
            <featureArt.study title="Scan and study illustration" />
          </div>
          <h3 className="nks-bento-title" id="nks-bento-scan">Scan a page back into text</h3>
          <p className="nks-bento-body">
            Photograph printed or handwritten notes and turn them back into an editable
            page with OCR.
          </p>
          <ul className="nks-price-list" style={{ marginTop: 2 }}>
            <li><CheckMark size={14} /><span>English and Hindi OCR</span></li>
          </ul>
          <Link to="/scan-notes" className="nks-underline" style={{ alignSelf: 'flex-start', fontSize: '0.82rem', color: 'var(--nks-text-blue)', fontWeight: 600 }}>
            Try scan notes
          </Link>
        </article>
      </div>
    </div>
  </section>
);
