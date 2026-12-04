// ============================================================
// The sticky wall.
//
// One component, used on the home screen and inside the editor. It is the same
// list in both places — a sticky written on the wall appears in the editor's
// insert panel, and a sticky dragged onto a note appears on the wall — because
// both read `@/lib/stickies`.
//
// Layout is a fixed masonry-ish grid of six, not a free canvas. On a phone a
// free canvas is unusable with a thumb, and on a desktop home screen it turns
// the page into a mess. The playground is where stickies move freely; this is
// where they are read.
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
// Optional, not required: the wall is mounted on the dashboard, inside the
// editor's panel and — in tests — on its own. Requiring an AuthProvider made
// the component unusable anywhere the provider was not already above it.
import { useOptionalAuth } from '@/contexts/AuthContext';
import {
  STICKY_EVENT,
  STICKY_TONES,
  STICKY_WALL_LIMIT,
  addSticky,
  dueLabel,
  isOverdue,
  orderForWall,
  parseWhen,
  readStickies,
  removeSticky,
  toggleStickyDone,
  toneOf,
  updateSticky,
  type Sticky,
  type StickyTone,
} from '@/lib/stickies';

export interface StickyWallProps {
  /** Where this wall sits. Recorded on new stickies. */
  surface: 'home' | 'editor';
  className?: string;
  /** Show every sticky rather than the six newest. */
  showAll?: boolean;
  /** Called when the reader wants to see the rest. */
  onShowAll?: () => void;
}

export const StickyWall: React.FC<StickyWallProps> = ({ surface, className, showAll = false, onShowAll }) => {
  const { user } = useOptionalAuth() ?? { user: null };
  const ownerId = user?.id ?? 'anon';
  const [items, setItems] = useState<Sticky[]>(() => readStickies(ownerId));
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  const [tone, setTone] = useState<StickyTone>('sun');
  const [when, setWhen] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const reread = useCallback(() => setItems(readStickies(ownerId)), [ownerId]);

  // Same tab, another component wrote. `storage` alone does not fire for that,
  // which is why the store dispatches its own event.
  useEffect(() => {
    const onLocal = () => reread();
    const onStorage = (e: StorageEvent) => { if (!e.key || e.key.includes('stickies')) reread(); };
    window.addEventListener(STICKY_EVENT, onLocal as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(STICKY_EVENT, onLocal as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, [reread]);

  useEffect(() => { if (composing) inputRef.current?.focus(); }, [composing]);

  const ordered = useMemo(() => orderForWall(items), [items]);
  const visible = showAll ? ordered : ordered.slice(0, STICKY_WALL_LIMIT);
  const hidden = Math.max(0, ordered.length - visible.length);

  const save = () => {
    if (!draft.trim()) return;
    addSticky({ text: draft, tone, dueAt: parseWhen(when), from: surface }, ownerId);
    setDraft('');
    setWhen('');
    setComposing(false);
    reread();
  };

  return (
    <section className={cn('nn-sticky-wall', className)} aria-label="Sticky notes">
      <div className="nn-sticky-head">
        <h2>Sticky notes</h2>
        <div className="nn-sticky-head-actions">
          {hidden > 0 && onShowAll && (
            <button type="button" className="nn-sticky-more" onClick={onShowAll}>
              +{hidden} more
            </button>
          )}
          <button
            type="button"
            className="nn-sticky-add"
            aria-label="New sticky note"
            onClick={() => setComposing((v) => !v)}
          >
            {composing ? <X size={15} /> : <Plus size={15} />}
          </button>
        </div>
      </div>

      {composing && (
        <form
          className="nn-sticky-composer"
          onSubmit={(e) => { e.preventDefault(); save(); }}
        >
          <textarea
            ref={inputRef}
            className="nn-sticky-input"
            rows={2}
            placeholder="One thought, or something to remember…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter saves, Shift+Enter is a new line: the wall is for short
              // notes, and a two-key save would make it feel like a form.
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
              if (e.key === 'Escape') setComposing(false);
            }}
          />
          <div className="nn-sticky-composer-row">
            <div className="nn-sticky-tones" role="radiogroup" aria-label="Paper colour">
              {STICKY_TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={tone === t.id}
                  aria-label={t.label}
                  className={cn('nn-sticky-tone', tone === t.id && 'is-on')}
                  style={{ background: t.fill, color: t.ink }}
                  onClick={() => setTone(t.id)}
                />
              ))}
            </div>
            <input
              className="nn-sticky-when"
              placeholder="When? today / tomorrow"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              aria-label="Schedule this sticky (optional)"
            />
            <button type="submit" className="nn-sticky-save" disabled={!draft.trim()}>
              Pin it
            </button>
          </div>
        </form>
      )}

      {visible.length === 0 && !composing ? (
        <button type="button" className="nn-sticky-empty" onClick={() => setComposing(true)}>
          <Plus size={16} />
          <span>Pin a thought — it shows up here and in the editor.</span>
        </button>
      ) : (
        <ul className="nn-sticky-grid">
          {visible.map((sticky) => {
            const t = toneOf(sticky.tone);
            const overdue = isOverdue(sticky);
            return (
              <li
                key={sticky.id}
                className={cn('nn-sticky', sticky.doneAt && 'is-done', overdue && 'is-overdue')}
                style={{ background: t.fill, color: t.ink }}
              >
                {editing === sticky.id ? (
                  <textarea
                    className="nn-sticky-edit"
                    defaultValue={sticky.text}
                    autoFocus
                    rows={3}
                    onBlur={(e) => {
                      updateSticky(sticky.id, { text: e.target.value }, ownerId);
                      setEditing(null);
                      reread();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditing(null);
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
                    }}
                  />
                ) : (
                  <button type="button" className="nn-sticky-text" onClick={() => setEditing(sticky.id)}>
                    {sticky.text}
                  </button>
                )}

                <div className="nn-sticky-foot">
                  {sticky.dueAt ? (
                    <button
                      type="button"
                      className={cn('nn-sticky-due', sticky.doneAt && 'is-done', overdue && 'is-overdue')}
                      onClick={() => { toggleStickyDone(sticky.id, ownerId); reread(); }}
                      aria-label={sticky.doneAt ? 'Mark as not done' : 'Mark as done'}
                    >
                      <Check size={11} />
                      {dueLabel(sticky.dueAt)}
                    </button>
                  ) : (
                    <span className="nn-sticky-when-label">
                      {new Date(sticky.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                    </span>
                  )}
                  <button
                    type="button"
                    className="nn-sticky-remove"
                    aria-label="Delete sticky note"
                    onClick={() => { removeSticky(sticky.id, ownerId); reread(); }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default StickyWall;
