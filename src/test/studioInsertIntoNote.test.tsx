// ============================================================
// "Insert into note" — the round trip through the real insert machinery.
//
// The editor page wires the Studio event to `blockEditor.setBlocks`, splicing a
// new block after the focused one. Rendering the whole editor page here would
// pull in routes, sync and the AI gateway, so this test mirrors that exact
// splice against the real `useBlockEditor` hook — the same data path, without
// the page shell.
//
// What it proves: an answer arrives as a *new* block, adjacent to the caret, and
// the user's existing text is untouched. What it does not prove: anything about
// the live AI response that produced the text.
// ============================================================

import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useBlockEditor } from '@/hooks/useBlockEditor';
import { createBlock } from '@/types/block';
import { insertIntoEditor, STUDIO_INSERT_EVENT, type InsertBlockKind } from '@/lib/editor/contextBridge';

/** Mirrors the splice in src/pages/Index.tsx exactly. */
function applyInsert(
  blocks: ReturnType<typeof createBlock>[],
  targetId: string | null,
  content: string,
  kind: InsertBlockKind,
) {
  const block = createBlock(kind === 'code' ? 'code' : 'text', content);
  const index = targetId ? blocks.findIndex((b) => b.id === targetId) : -1;
  const next = [...blocks];
  if (index === -1) next.push(block);
  else next.splice(index + 1, 0, block);
  return next;
}

beforeEach(() => {
  localStorage.clear();
});

describe('studio insert round trip', () => {
  it('adds the answer as a new block and leaves the original text alone', () => {
    const { result } = renderHook(() => useBlockEditor());

    const original = result.current.blocks[0];
    act(() => {
      result.current.updateBlock(original.id, { content: 'This is my own paragraph.' });
    });
    const originalText = result.current.blocks[0].content;

    const next = applyInsert(result.current.blocks, original.id, 'Skill output here.', 'text');
    act(() => {
      result.current.setBlocks(next);
    });

    expect(result.current.blocks).toHaveLength(2);
    // Nothing the user wrote was replaced.
    expect(result.current.blocks[0].content).toBe(originalText);
    // The answer sits immediately after the block the caret was in.
    expect(result.current.blocks[1].content).toBe('Skill output here.');
  });

  it('honours the requested block kind', () => {
    const { result } = renderHook(() => useBlockEditor());
    const target = result.current.blocks[0].id;

    const next = applyInsert(result.current.blocks, target, 'const x = 1;', 'code');
    act(() => {
      result.current.setBlocks(next);
    });

    expect(result.current.blocks[1].type).toBe('code');
  });

  it('appends at the end when no block is focused', () => {
    const { result } = renderHook(() => useBlockEditor());
    const next = applyInsert(result.current.blocks, null, 'Trailing note', 'text');
    act(() => {
      result.current.setBlocks(next);
    });

    const last = result.current.blocks[result.current.blocks.length - 1];
    expect(last.content).toBe('Trailing note');
  });

  it('the bridge event carries the text the splice needs', () => {
    let received: { content: string; kind: InsertBlockKind } | null = null;
    const listener = (event: Event) => {
      received = (event as CustomEvent<{ content: string; kind: InsertBlockKind }>).detail;
      event.preventDefault();
    };
    window.addEventListener(STUDIO_INSERT_EVENT, listener);

    const claimed = insertIntoEditor('Answer text', 'quote');
    window.removeEventListener(STUDIO_INSERT_EVENT, listener);

    expect(claimed).toBe(true);
    expect(received).toEqual({ content: 'Answer text', kind: 'quote' });
  });

  it('puts an insert on the undo stack like any other edit', () => {
    // Note on the hook's history model (pre-existing, unchanged here): the very
    // first mutation of a session is not undoable, because history starts at -1
    // and `undo` requires an earlier entry. So this asserts the second insert is
    // undoable and the first survives — which is what "the insert is in history"
    // means in practice.
    const { result } = renderHook(() => useBlockEditor());

    act(() => {
      result.current.setBlocks(applyInsert(result.current.blocks, result.current.blocks[0].id, 'First', 'text'));
    });
    act(() => {
      result.current.setBlocks(
        applyInsert(result.current.blocks, result.current.blocks[1].id, 'Second', 'text'),
      );
    });
    expect(result.current.blocks.map((block) => block.content)).toContain('Second');

    act(() => {
      result.current.undo();
    });

    const contents = result.current.blocks.map((block) => block.content);
    expect(contents).toContain('First');
    expect(contents).not.toContain('Second');
  });
});
