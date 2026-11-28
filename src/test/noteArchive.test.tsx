// The archive flow is a real feature again, not a decorative nav entry.
//
// Before this existed the sidebar's "Archive" link pointed at
// /notebooks?archived=1 and DesktopNotes ignored the parameter, so the page
// silently showed every note. These tests pin the behaviour that makes the
// nav item honest.

import React from 'react';
import { cleanup, render, screen, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useNoteMeta } from '@/components/desktop/store';

function Probe({ id }: { id: string }) {
  const { isArchived, toggleArchived } = useNoteMeta();
  return (
    <div>
      <span data-testid="archived">{String(isArchived(id))}</span>
      <button onClick={() => toggleArchived(id)}>toggle</button>
    </div>
  );
}

describe('note archive flag', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('starts unarchived', () => {
    render(<Probe id="n1" />);
    expect(screen.getByTestId('archived').textContent).toBe('false');
  });

  it('archives, persists the flag, and unarchives again', () => {
    const { getByText } = render(<Probe id="n1" />);
    act(() => getByText('toggle').click());
    expect(screen.getByTestId('archived').textContent).toBe('true');

    const stored = JSON.parse(localStorage.getItem('niknote.desktop.noteMeta.v1') || '{}');
    expect(stored.n1.archived).toBe(true);
    // The status key is preserved so archiving never resets a board column.
    expect(stored.n1.status).toBeDefined();

    act(() => getByText('toggle').click());
    expect(screen.getByTestId('archived').textContent).toBe('false');
  });

  it('keeps archive state independent per note', () => {
    localStorage.setItem('niknote.desktop.noteMeta.v1', JSON.stringify({ a: { status: 'todo', archived: true } }));
    render(
      <>
        <Probe id="a" />
        <Probe id="b" />
      </>,
    );
    const values = screen.getAllByTestId('archived').map((n) => n.textContent);
    expect(values).toEqual(['true', 'false']);
  });
});
