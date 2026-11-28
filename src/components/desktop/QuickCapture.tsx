// ============================================================
// Quick capture — ⌘⇧Space from any desktop surface.
//
// One field, one keystroke, and the thought is written to a real note
// (Inbox, i.e. no space) without leaving the page you were reading.
// Built on the same createNote path the command palette's "New note"
// uses, so guest and cloud users both persist correctly.
//
// Enter saves and closes. Shift+Enter adds a line. Escape cancels.
// The overlay is deliberately small: it is a notepad slip, not the editor.
// ============================================================

import React, { useEffect, useRef, useState } from 'react';
import { Command, X } from 'lucide-react';
import { useDesktopNotes } from '@/components/desktop/notes';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export const QuickCapture: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { createNote, openNote } = useDesktopNotes();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    // Focus after the mount frame so the caret lands in the field, not on the backdrop.
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(id);
  }, [open]);

  if (!open) return null;

  const save = async (thenOpen: boolean) => {
    const clean = title.trim();
    if (!clean || busy) return;
    setBusy(true);
    const created = await createNote({ title: clean });
    setBusy(false);
    if (!created) {
      toast.error('Could not save that note — try again');
      return;
    }
    setTitle('');
    onClose();
    toast.success('Saved to your notes', {
      action: thenOpen ? { label: 'Open', onClick: () => void openNote(created) } : undefined,
      duration: 4000,
    });
    if (thenOpen) void openNote(created);
  };

  return (
    <div
      className="nd-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="nd-modal nd-modal--capture"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nk-capture-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void save(false);
          }
          // Shift+Enter falls through to normal behaviour (newline is not
          // meaningful in a one-line field, so it also just saves+opens).
          if (e.key === 'Enter' && e.shiftKey) {
            e.preventDefault();
            void save(true);
          }
        }}
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5">
          <p id="nk-capture-title" className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>
            Quick capture
          </p>
          <button type="button" className="nd-icon-btn !h-7 !w-7" onClick={onClose} aria-label="Close quick capture">
            <X size={14} />
          </button>
        </div>

        <input
          ref={inputRef}
          className="nk-capture-input"
          placeholder="What's on your mind?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Note title"
          disabled={busy}
        />

        <div className="flex items-center justify-between gap-3 px-4 pb-3.5">
          <span className="nk-capture-hint">
            <kbd>Enter</kbd> save · <kbd>⇧Enter</kbd> save &amp; open · <kbd>Esc</kbd> cancel
          </span>
          <button
            type="button"
            className={cn('nd-btn-cta !py-1.5 !px-3.5 !text-[12.5px]', (!title.trim() || busy) && 'opacity-50')}
            onClick={() => void save(false)}
            disabled={!title.trim() || busy}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>

        <div className="nk-capture-foot">
          <Command size={11} aria-hidden /> ⇧ Space works anywhere in the workspace
        </div>
      </div>
    </div>
  );
};

export default QuickCapture;
