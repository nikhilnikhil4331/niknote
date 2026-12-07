import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useDarkMode } from './useDarkMode';
import { WORKSPACE_THEME_KEY } from '@/lib/theme';

/**
 * The contract changed deliberately when dark mode became app-wide.
 *
 * This hook used to own its own `'theme'` key and paint <html> itself. That is
 * exactly how the handwriting page could disagree with the workspace header
 * about the reader's choice. Now the preference lives in `@/lib/theme` and this
 * hook is a thin view over it: it reads the shared preference and writes
 * through `setThemePref`, which paints and mirrors both keys in one place.
 *
 * So these assert the shared state, not that this one hook touches the DOM —
 * there is one writer of the theme now, and it is not this file.
 */
describe('useDarkMode', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove('dark');
  });

  it('reads a saved theme through the shared preference', () => {
    localStorage.setItem(WORKSPACE_THEME_KEY, 'dark');
    const { result } = renderHook(() => useDarkMode());
    expect(result.current.isDark).toBe(true);
  });

  it('still understands the legacy key a reader may have set earlier', () => {
    localStorage.setItem('theme', 'dark');
    const { result } = renderHook(() => useDarkMode());
    expect(result.current.isDark).toBe(true);
  });

  it('persists toggles in the shared key and mirrors the legacy one', () => {
    const { result } = renderHook(() => useDarkMode());
    expect(result.current.isDark).toBe(false);

    act(() => result.current.toggle());
    expect(result.current.isDark).toBe(true);
    expect(localStorage.getItem(WORKSPACE_THEME_KEY)).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    act(() => result.current.toggle());
    expect(result.current.isDark).toBe(false);
    expect(localStorage.getItem(WORKSPACE_THEME_KEY)).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('paints the document root, so every route inherits the choice', () => {
    const { result } = renderHook(() => useDarkMode());
    act(() => result.current.toggle());
    expect(document.documentElement).toHaveClass('dark');
    act(() => result.current.toggle());
    expect(document.documentElement).not.toHaveClass('dark');
  });
});
