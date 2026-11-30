// ============================================================
// Editor ↔ Studio bridge tests.
//
// These cover the contract only: publish, read, clear, and the "did anyone
// listen?" answer that decides whether the Studio offers an insert or a copy.
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  clearEditorSelection,
  getEditorSelection,
  insertIntoEditor,
  publishEditorSelection,
  EDITOR_SELECTION_EVENT,
  STUDIO_INSERT_EVENT,
  type EditorSelectionSnapshot,
} from '@/lib/editor/contextBridge';

const snapshot = (overrides: Partial<EditorSelectionSnapshot> = {}): EditorSelectionSnapshot => ({
  blockId: 'block-1',
  text: 'the mitochondria is the powerhouse',
  start: 4,
  end: 40,
  noteText: 'Cell biology\n\nthe mitochondria is the powerhouse',
  origin: 'blocks',
  publishedAt: 1_700_000_000_000,
  ...overrides,
});

beforeEach(() => {
  clearEditorSelection();
});

afterEach(() => {
  clearEditorSelection();
});

describe('selection publishing', () => {
  it('keeps the latest snapshot readable without a subscription', () => {
    const value = snapshot();
    publishEditorSelection(value);
    expect(getEditorSelection()).toEqual(value);
  });

  it('notifies listeners with the snapshot', () => {
    const seen: Array<EditorSelectionSnapshot | null> = [];
    const listener = (event: Event) => seen.push((event as CustomEvent<EditorSelectionSnapshot>).detail);
    window.addEventListener(EDITOR_SELECTION_EVENT, listener);

    publishEditorSelection(snapshot());
    window.removeEventListener(EDITOR_SELECTION_EVENT, listener);

    expect(seen).toHaveLength(1);
    expect(seen[0]?.text).toContain('mitochondria');
  });

  it('clears the snapshot when a note closes, so no stale context survives', () => {
    publishEditorSelection(snapshot());

    const seen: Array<unknown> = [];
    const listener = (event: Event) => seen.push((event as CustomEvent).detail);
    window.addEventListener(EDITOR_SELECTION_EVENT, listener);
    clearEditorSelection();
    window.removeEventListener(EDITOR_SELECTION_EVENT, listener);

    expect(getEditorSelection()).toBeNull();
    expect(seen).toEqual([null]);
  });

  it('starts empty, so a fresh Studio never guesses a selection', () => {
    expect(getEditorSelection()).toBeNull();
  });
});

describe('inserting a Studio result', () => {
  it('reports false when no editor is listening', () => {
    expect(insertIntoEditor('some output')).toBe(false);
  });

  it('reports true when an editor claims the insert', () => {
    const listener = (event: Event) => {
      event.preventDefault();
    };
    window.addEventListener(STUDIO_INSERT_EVENT, listener);
    const ok = insertIntoEditor('some output');
    window.removeEventListener(STUDIO_INSERT_EVENT, listener);

    expect(ok).toBe(true);
  });

  it('delivers the content and the requested block kind', () => {
    let detail: { content: string; kind: string } | null = null;
    const listener = (event: Event) => {
      detail = (event as CustomEvent<{ content: string; kind: string }>).detail;
      event.preventDefault();
    };
    window.addEventListener(STUDIO_INSERT_EVENT, listener);
    insertIntoEditor('# Notes\n\n- one', 'quote');
    window.removeEventListener(STUDIO_INSERT_EVENT, listener);

    expect(detail).toEqual({ content: '# Notes\n\n- one', kind: 'quote' });
  });

  it('refuses empty output instead of inserting a blank block', () => {
    let fired = false;
    const listener = () => {
      fired = true;
    };
    window.addEventListener(STUDIO_INSERT_EVENT, listener);
    const ok = insertIntoEditor('   ');
    window.removeEventListener(STUDIO_INSERT_EVENT, listener);

    expect(ok).toBe(false);
    expect(fired).toBe(false);
  });
});
