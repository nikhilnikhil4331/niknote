// ============================================================
// Editor ⇄ Studio bridge.
//
// The Studio lives on its own route, so it cannot reach the editor's React
// state directly. This module is the single place where the open editor
// publishes "what the user is looking at" and where the Studio asks for it —
// and where the Studio sends a result *back* into the note.
//
// Two rules keep this honest:
//   1. Publishing is passive. The editor pushes a snapshot; nothing here reads
//      the document, a DOM node or a token.
//   2. Inserting never overwrites. A result arrives as a new block *after* the
//      block the user was in, so nothing they typed is replaced.
//
// The snapshot is deliberately small (selection + the block it came from) and
// lives in memory only: it is never persisted, so a refresh cannot resurrect a
// stale selection.
// ============================================================

export type InsertBlockKind = 'text' | 'heading1' | 'heading2' | 'heading3' | 'bullet' | 'numbered' | 'todo' | 'quote' | 'code' | 'callout' | 'divider';

export interface EditorSelectionSnapshot {
  /** The block the caret/selection is in, if any. */
  blockId: string | null;
  /** Selected text, trimmed. Empty when the caret sits in an empty block. */
  text: string;
  /** Character offsets within the block, for callers that care. */
  start: number;
  end: number;
  /** Plain text of the whole note at publish time (already in the page). */
  noteText: string;
  /** Where the editor got the text: a real block document or handwriting lines. */
  origin: 'blocks' | 'handwriting';
  publishedAt: number;
}

export const EDITOR_SELECTION_EVENT = 'niknote:editor-selection';
export const STUDIO_INSERT_EVENT = 'niknote:studio-insert';

let latest: EditorSelectionSnapshot | null = null;

/** Called by the editor on every meaningful selection change. */
export function publishEditorSelection(snapshot: EditorSelectionSnapshot): void {
  latest = snapshot;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EDITOR_SELECTION_EVENT, { detail: snapshot }));
  }
}

/** Called by the editor when it unmounts, so a closed note leaves no context. */
export function clearEditorSelection(): void {
  latest = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EDITOR_SELECTION_EVENT, { detail: null }));
  }
}

/** Read the most recent snapshot without subscribing. */
export function getEditorSelection(): EditorSelectionSnapshot | null {
  return latest;
}

/**
 * Send text from the Studio into the open note as a new block.
 *
 * Returns false when nothing is listening (the user is not in the editor), so
 * the caller can offer Copy instead of pretending the insert worked.
 */
export function insertIntoEditor(content: string, kind: InsertBlockKind = 'text'): boolean {
  if (typeof window === 'undefined' || !content.trim()) return false;
  const request = new CustomEvent(STUDIO_INSERT_EVENT, {
    detail: { content, kind },
    cancelable: true,
  });
  window.dispatchEvent(request);
  // A listener calls preventDefault() to claim the insert.
  return request.defaultPrevented;
}
