import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, X } from 'lucide-react';
import { BrandLockup } from '@/components/brand/BrandMark';
import { closeDesktopQuickWidget, focusNikNoteMainWindow } from '@/lib/nativeDesktop';
import '@/styles/niknote-site.css';
import './desktop-quick-widget.css';

const STORAGE_KEY = 'niknote.desktop.quick-widget.note.v1';

function readSavedNote() {
  if (typeof window === 'undefined') return '';
  try { return window.localStorage.getItem(STORAGE_KEY) ?? ''; }
  catch { return ''; }
}

export default function DesktopQuickWidget() {
  const [note, setNote] = useState(readSavedNote);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    setSaved(false);
    const timeout = window.setTimeout(() => {
      try {
        if (note.trim()) window.localStorage.setItem(STORAGE_KEY, note);
        else window.localStorage.removeItem(STORAGE_KEY);
        setSaved(true);
      } catch {
        setSaved(false);
      }
    }, 180);
    return () => window.clearTimeout(timeout);
  }, [note]);

  return (
    <div className="nks-site nn-quick-widget" data-nks-theme="light">
      <section className="nn-quick-widget-card" aria-label="NikNote desktop quick note">
        <header className="nn-quick-widget-head" data-tauri-drag-region>
          <BrandLockup size={24} />
          <span className="nn-quick-widget-label" data-tauri-drag-region>QUICK NOTE</span>
          <button type="button" className="nn-quick-widget-icon" onClick={() => void closeDesktopQuickWidget()} aria-label="Close desktop widget" title="Close widget">
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <label className="nn-quick-widget-prompt" htmlFor="nn-quick-note">Keep a thought in sight.</label>
        <textarea
          id="nn-quick-note"
          className="nn-quick-widget-input"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="A reminder, an idea, or today’s one thing…"
          maxLength={2000}
          autoFocus
        />
        <footer className="nn-quick-widget-foot">
          <span className="nn-quick-widget-saved" aria-live="polite">
            <Check size={13} aria-hidden="true" /> {saved ? 'Saved on this PC' : 'Saving…'}
          </span>
          <button type="button" className="nn-quick-widget-open" onClick={() => void focusNikNoteMainWindow()}>
            Open NikNote <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </footer>
      </section>
    </div>
  );
}
