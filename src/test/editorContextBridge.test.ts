// The note editor receives real generated text through this event bridge.
import { describe, it, expect } from 'vitest';
import { insertIntoEditor, STUDIO_INSERT_EVENT } from '@/lib/editor/contextBridge';

describe('inserting study output into a note', () => {
  it('reports false when no editor is listening', () => {
    expect(insertIntoEditor('some output')).toBe(false);
  });

  it('reports true when an editor claims the insert', () => {
    const listener = (event: Event) => event.preventDefault();
    window.addEventListener(STUDIO_INSERT_EVENT, listener);
    const ok = insertIntoEditor('some output');
    window.removeEventListener(STUDIO_INSERT_EVENT, listener);
    expect(ok).toBe(true);
  });

  it('delivers content and the requested block kind', () => {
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
    const listener = () => { fired = true; };
    window.addEventListener(STUDIO_INSERT_EVENT, listener);
    const ok = insertIntoEditor('   ');
    window.removeEventListener(STUDIO_INSERT_EVENT, listener);
    expect(ok).toBe(false);
    expect(fired).toBe(false);
  });
});
