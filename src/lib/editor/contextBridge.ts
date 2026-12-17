// NikNote editor bridge for placing generated study material into the open note.
// Insert requests are event-based because the note editor and study tools live
// on separate routes. Nothing publishes or exposes the current note selection.

export type InsertBlockKind = 'text' | 'heading1' | 'heading2' | 'heading3' | 'bullet' | 'numbered' | 'todo' | 'quote' | 'code' | 'callout' | 'divider';

export const STUDIO_INSERT_EVENT = 'niknote:studio-insert';

/**
 * Send generated text into the open note as a new block. Returns false when no
 * editor is listening, so the caller can offer Copy instead of claiming success.
 */
export function insertIntoEditor(content: string, kind: InsertBlockKind = 'text'): boolean {
  if (typeof window === 'undefined' || !content.trim()) return false;
  const request = new CustomEvent(STUDIO_INSERT_EVENT, {
    detail: { content, kind },
    cancelable: true,
  });
  window.dispatchEvent(request);
  return request.defaultPrevented;
}
