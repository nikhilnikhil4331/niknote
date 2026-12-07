// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  LEGACY_THEME_KEY,
  WORKSPACE_THEME_KEY,
  applyTheme,
  readThemePref,
  resolveTheme,
  setThemePref,
} from '@/lib/theme';

/**
 * The complaint these tests answer: "dark mode is not properly implemented
 * across the whole app." It was not — the theme installed itself from
 * DesktopShell, and only 13 of 58 routes are inside that shell. Study, the
 * editor and NikAI stayed light.
 *
 * So these pin the property that was missing (one global preference painted on
 * <html>) rather than the internals that happen to satisfy it today.
 */
describe('one theme for the whole app', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-nks-studio');
    document.documentElement.style.colorScheme = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('paints the dark class on the document root, which every route inherits', () => {
    applyTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.nksStudio).toBe('midnight');

    applyTheme('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.dataset.nksStudio).toBe('paper');
  });

  it('tells the browser the colour scheme, so native controls match the page', () => {
    applyTheme('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    applyTheme('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('writes both the current and the legacy key, so no reader disagrees', () => {
    setThemePref('dark');
    expect(localStorage.getItem(WORKSPACE_THEME_KEY)).toBe('dark');
    expect(localStorage.getItem(LEGACY_THEME_KEY)).toBe('dark');

    setThemePref('light');
    expect(localStorage.getItem(WORKSPACE_THEME_KEY)).toBe('light');
    expect(localStorage.getItem(LEGACY_THEME_KEY)).toBe('light');
  });

  it('honours the OS when the preference is system', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('dark'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    expect(resolveTheme('system')).toBe('dark');
  });

  it('falls back to the legacy key when only that one was ever written', () => {
    localStorage.setItem(LEGACY_THEME_KEY, 'dark');
    expect(readThemePref()).toBe('dark');
  });

  it('prefers the current key over the legacy one when both exist', () => {
    localStorage.setItem(WORKSPACE_THEME_KEY, 'light');
    localStorage.setItem(LEGACY_THEME_KEY, 'dark');
    expect(readThemePref()).toBe('light');
  });

  it('survives blocked storage instead of throwing in private mode', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    vi.stubGlobal('localStorage', blocked);
    expect(() => readThemePref()).not.toThrow();
    expect(readThemePref()).toBe('system');
    // Painting still works; only persistence is unavailable.
    expect(() => setThemePref('dark')).not.toThrow();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

describe('the pre-paint boot script agrees with src/lib/theme', () => {
  // index.html cannot import a module before first paint, so the resolution
  // order is duplicated in an inline script. A copy that drifts is worse than
  // no copy: it flashes the wrong theme and nothing fails loudly. These assert
  // both places read the same keys and write the same three things.
  it('reads the same keys the module uses', async () => {
    const fs = await import('node:fs/promises');
    const html = await fs.readFile('index.html', 'utf8');
    expect(html).toContain(WORKSPACE_THEME_KEY);
    expect(html).toContain("localStorage.getItem('theme')");
  });

  it('sets the class, the studio attribute and colorScheme, like applyTheme does', async () => {
    const fs = await import('node:fs/promises');
    const html = await fs.readFile('index.html', 'utf8');
    expect(html).toMatch(/classList\.toggle\('dark'/);
    expect(html).toMatch(/data-nks-studio/);
    expect(html).toMatch(/colorScheme/);
  });

  it('runs before the React bundle, not after', async () => {
    const fs = await import('node:fs/promises');
    const html = await fs.readFile('index.html', 'utf8');
    const boot = html.indexOf('data-nks-studio');
    const bundle = html.indexOf('/src/main.tsx');
    expect(boot).toBeGreaterThan(-1);
    if (bundle > -1) expect(boot).toBeLessThan(bundle);
  });
});
