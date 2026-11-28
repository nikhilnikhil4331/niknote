// ============================================================
// NikNote — interactive paper playground
//
// This is not a mock of an editor. It renders the editor's *real* stock:
//   • the 16 style classes (.font-handwriting-1…16) that ship in
//     src/index.css, so what you preview is the family the editor uses
//   • the 12 inks from INK_COLOR_OPTIONS, by the same hex values
//   • ruled / graph / dotted / legal pages built on the editor's own
//     30px line rhythm (site-local CSS, scoped, theme-aware)
//   • a size control that maps to the editor's font size range
//
// "Open in editor" hands the note over through the editor's real
// sessionStorage channel — but only for a visitor whose owner id is
// known, because pages/Index.tsx rejects an untagged hand-off for cloud
// owners. Guests without a session get a first-run note instead, so the
// button never silently does nothing.
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { siteHandwritingStyles, siteInks, sitePapers, sampleNote } from '@/design-system/niknote';
import { blocksFromNoteText } from '@/lib/noteTemplates';
import { CheckMark, CompassStar, DoodleDots } from './art';
import type { InkColor, SitePaperStyle } from '@/types/notes';
import type { SiteHandwritingStyle } from '@/design-system/niknote';

const MAX_CHARS = 900;

interface PlaygroundProps {
  onOpenInEditor: (payload: {
    title: string;
    text: string;
    font: SiteHandwritingStyle['value'];
    inkColor: InkColor;
    paper: SitePaperStyle;
    fontSize: number;
  }) => void;
  /** True while the editor hand-off is being negotiated with auth. */
  pending?: boolean;
  /** Set by the page when the visitor has an owner id (guest or account). */
  canHandOff?: boolean;
}

export const PaperPlayground: React.FC<PlaygroundProps> = ({ onOpenInEditor, pending = false, canHandOff = false }) => {
  const [text, setText] = useState(sampleNote.body);
  const [fontValue, setFontValue] = useState<SiteHandwritingStyle['value']>(siteHandwritingStyles[0].value);
  const [inkValue, setInkValue] = useState<InkColor>('blue');
  const [paperValue, setPaperValue] = useState<SitePaperStyle>(sitePapers[1].value);
  const [fontSize, setFontSize] = useState(18);
  const [showAllStyles, setShowAllStyles] = useState(false);
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  const style = useMemo(
    () => siteHandwritingStyles.find((option) => option.value === fontValue) ?? siteHandwritingStyles[0],
    [fontValue],
  );
  const ink = useMemo(() => siteInks.find((option) => option.value === inkValue) ?? siteInks[1], [inkValue]);
  const paper = useMemo(() => sitePapers.find((option) => option.value === paperValue) ?? sitePapers[1], [paperValue]);

  // Keep the editable surface's text in sync without fighting the caret:
  // we only overwrite the DOM when the value actually differs (reset).
  useEffect(() => {
    const node = bodyRef.current;
    if (node && node.innerText !== text) node.innerText = text;
  }, [text]);

  const announce = (message: string) => {
    if (statusRef.current) statusRef.current.textContent = message;
  };

  const updateFromDom = useCallback(() => {
    const node = bodyRef.current;
    if (!node) return;
    let next = node.innerText.replace(/\u00A0/g, ' ');
    if (next.length > MAX_CHARS) {
      next = next.slice(0, MAX_CHARS);
      node.innerText = next;
      announce(`Trimmed to ${MAX_CHARS} characters for the preview.`);
      // put the caret back at the end
      const range = document.createRange();
      range.selectNodeContents(node);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    setText(next);
  }, []);

  const stylesToShow = showAllStyles ? siteHandwritingStyles : siteHandwritingStyles.slice(0, 6);
  // Only the moments while a hand-off is in flight disable the button; the
  // editor can always create the guest workspace for a first-time visitor.
  const canOpen = canHandOff && !pending;

  return (
    <section id="playground" className="nks-section" aria-labelledby="nks-playground-heading" style={{ scrollMarginTop: 80 }}>
      <div className="nks-container">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 28 }}>
          <div>
            <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />Interactive playground</p>
            <h2 id="nks-playground-heading" className="nks-h2" style={{ marginTop: 10 }}>
              Write a line. <span className="nks-marker" data-reveal="in">See it by hand.</span>
            </h2>
            <p className="nks-lead" style={{ marginTop: 12 }}>
              Type below and change the handwriting, ink and paper. Everything here is the
              same stock the editor uses.
            </p>
          </div>
          <div aria-hidden style={{ width: 84, color: 'var(--nks-blue)', opacity: 0.7 }}>
            <DoodleDots />
          </div>
        </div>

        <div className="nks-playground">
          <div className="nks-controls" aria-label="Playground controls">
            <div className="nks-control">
              <span className="nks-control-label">
                Handwriting <output>{style.label}</output>
              </span>
              <div className="nks-style-grid">
                {stylesToShow.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="nks-style-option"
                    aria-pressed={fontValue === option.value}
                    onClick={() => setFontValue(option.value)}
                  >
                    <span className={`nks-style-sample ${option.className}`} aria-hidden>{option.note}</span>
                    <span className="nks-style-name">{option.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="nks-btn nks-btn--ghost nks-btn--sm"
                style={{ width: '100%', marginTop: 2 }}
                aria-expanded={showAllStyles}
                onClick={() => setShowAllStyles((value) => !value)}
              >
                {showAllStyles ? 'Show fewer styles' : `Show all ${siteHandwritingStyles.length} styles`}
              </button>
            </div>

            <div className="nks-control">
              <span className="nks-control-label">
                Paper <output>{paper.label}</output>
              </span>
              <div className="nks-chip-row" role="group" aria-label="Paper style">
                {sitePapers.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="nks-chip"
                    aria-pressed={paperValue === option.value}
                    onClick={() => setPaperValue(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="nks-control">
              <span className="nks-control-label">
                Ink <output>{ink.label}</output>
              </span>
              <div className="nks-swatch-row" role="group" aria-label="Ink colour">
                {siteInks.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className="nks-swatch"
                    style={{ ['--sw' as string]: option.hex }}
                    aria-pressed={inkValue === option.value}
                    aria-label={`${option.label} ink`}
                    title={`${option.label} ink`}
                    onClick={() => setInkValue(option.value)}
                  />
                ))}
              </div>
            </div>

            <div className="nks-control">
              <label className="nks-control-label" htmlFor="nks-font-size">
                Size <output htmlFor="nks-font-size">{fontSize}px</output>
              </label>
              <input
                id="nks-font-size"
                className="nks-range"
                type="range"
                min={14}
                max={26}
                step={1}
                value={fontSize}
                onChange={(event) => setFontSize(Number(event.target.value))}
              />
            </div>
          </div>

          <div>
            <div className="nks-paper-stage">
              <div
                className={`nks-paper-sheet ${paper.className}`}
                data-paper={paper.value}
                style={{ color: ink.hex }}
                role="group"
                aria-label={`${paper.label} page, ${style.label} handwriting, ${ink.label.toLowerCase()} ink`}
              >
                <span className={`nks-paper-title ${style.className}`} style={{ fontSize: `${fontSize + 4}px` }}>
                  {sampleNote.title}
                </span>
                <p
                  ref={bodyRef}
                  className={`nks-paper-body ${style.className}`}
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Your note text — try typing"
                  tabIndex={0}
                  aria-describedby="nks-playground-hint"
                  data-placeholder="Type your own line here…"
                  data-gramm="false"
                  spellCheck={false}
                  style={{ fontSize: `${fontSize}px`, caretColor: ink.hex }}
                  onInput={updateFromDom}
                  onBlur={updateFromDom}
                  onPaste={(event) => {
                    // Paste as plain text so foreign markup can never enter the preview.
                    event.preventDefault();
                    const pasted = event.clipboardData?.getData('text/plain') ?? '';
                    document.execCommand('insertText', false, pasted);
                  }}
                />
                <span className={`sr-only`}>
                  Preview uses {style.label} handwriting in {ink.label.toLowerCase()} on {paper.label.toLowerCase()} paper.
                </span>
              </div>

              <div className="nks-playground-bar">
                <button
                  type="button"
                  className="nks-btn nks-btn--primary nks-btn--sm"
                  onClick={() => onOpenInEditor({
                    title: sampleNote.title,
                    text: text.trim() || sampleNote.body,
                    font: fontValue,
                    inkColor: inkValue,
                    paper: paper.value,
                    fontSize,
                  })}
                  aria-disabled={!canOpen}
                  title={canOpen ? undefined : 'Opening the editor — the guest workspace is being created.'}
                  data-nks-cursor={pending ? 'loading' : undefined}
                >
                  {pending ? <CompassStar className="nks-star-spin" width={16} height={16} aria-hidden /> : null}
                  {pending ? 'Opening editor…' : 'Open this note in the editor'}
                </button>
                <button
                  type="button"
                  className="nks-btn nks-btn--ghost nks-btn--sm"
                  onClick={() => {
                    setText(sampleNote.body);
                    setFontValue(siteHandwritingStyles[0].value);
                    setInkValue('blue');
                    setPaperValue('ruled');
                    setFontSize(18);
                    announce('Playground reset to the sample note.');
                  }}
                >
                  Reset
                </button>
                <span className="nks-bar-note" id="nks-playground-hint">
                  {text.length}/{MAX_CHARS} used
                </span>
              </div>
            </div>

            <p className="nks-small" style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <span aria-hidden style={{ marginTop: 3, color: 'var(--nks-success)' }}><CheckMark size={14} /></span>
              <span>
                Opens in the real editor with your handwriting, ink and paper — a private guest
                workspace is created on first use, with no sign-up wall.
              </span>
            </p>
            <p ref={statusRef} className="sr-only" role="status" aria-live="polite" />
          </div>
        </div>
      </div>
    </section>
  );
};
