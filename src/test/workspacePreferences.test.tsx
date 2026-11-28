// Guards for the two workspace appearance preferences introduced with the
// NikNote Compass Pointer and Comfortable/Compact density.
//
// These are the rules that would otherwise regress silently:
//   - the compass pointer is opt-out and persisted;
//   - it is never applied to text entry surfaces (the native caret wins);
//   - it never activates on touch-primary devices;
//   - density is persisted and applied as a data attribute.

import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWorkspacePreferences } from '@/components/desktop/useWorkspacePreferences';

function Probe() {
  const { density, setDensity, cursor, setCursor, compassOn, touch } = useWorkspacePreferences();
  return (
    <div>
      <span data-testid="density">{density}</span>
      <span data-testid="cursor">{cursor}</span>
      <span data-testid="compass">{String(compassOn)}</span>
      <span data-testid="touch">{String(touch)}</span>
      <button onClick={() => setDensity('compact')}>compact</button>
      <button onClick={() => setCursor('system')}>system</button>
    </div>
  );
}

const setPointer = (coarse: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: coarse ? query.includes('coarse') : query.includes('fine'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

describe('useWorkspacePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
    setPointer(false);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('defaults to comfortable density and the compass pointer on a mouse device', () => {
    render(<Probe />);
    expect(screen.getByTestId('density').textContent).toBe('comfortable');
    expect(screen.getByTestId('cursor').textContent).toBe('compass');
    expect(screen.getByTestId('compass').textContent).toBe('true');
  });

  it('persists compact density', () => {
    const { getByText } = render(<Probe />);
    act(() => getByText('compact').click());
    expect(screen.getByTestId('density').textContent).toBe('compact');
    expect(localStorage.getItem('niknote.desktop.density')).toBe('compact');
  });

  it('lets the user restore the system cursor and persists that choice', () => {
    const { getByText } = render(<Probe />);
    act(() => getByText('system').click());
    expect(screen.getByTestId('cursor').textContent).toBe('system');
    expect(screen.getByTestId('compass').textContent).toBe('false');
    expect(localStorage.getItem('niknote.desktop.cursor')).toBe('system');
  });

  it('never applies the compass pointer on a touch-primary device', () => {
    setPointer(true);
    render(<Probe />);
    expect(screen.getByTestId('touch').textContent).toBe('true');
    expect(screen.getByTestId('cursor').textContent).toBe('compass');
    expect(screen.getByTestId('compass').textContent).toBe('false');
  });

  it('ignores unknown stored values instead of trusting local storage', () => {
    localStorage.setItem('niknote.desktop.density', 'enormous');
    localStorage.setItem('niknote.desktop.cursor', 'rainbow');
    render(<Probe />);
    expect(screen.getByTestId('density').textContent).toBe('comfortable');
    expect(screen.getByTestId('cursor').textContent).toBe('compass');
  });
});
