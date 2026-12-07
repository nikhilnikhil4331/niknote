// ============================================================
// NikNote — one theme, every route.
//
// The bug this file exists to fix: the workspace theme (Paper Studio /
// Midnight Studio) used to be installed by `useWorkspaceTheme`, which only
// DesktopShell called. Thirteen of fifty-eight routes are wrapped in
// DesktopShell, so dark mode worked on the dashboard and then fell off the
// moment you opened Study, the editor, or NikAI — the three surfaces people
// actually sit in for an hour. It looked like "dark mode is half done"
// because that is exactly what it was.
//
// The rules, deliberately the same ones useWorkspaceTheme documented, now
// applied at the root instead of at a shell:
//
//   • one storage key ('niknote.workspace.theme') is the preference;
//   • 'system' follows the OS live, not once at mount;
//   • the `dark` class on <html> is the single paint switch, because both
//     Tailwind's dark variants and every hand-written `.dark` rule read it;
//   • the resolved theme is painted before first paint by the boot script in
//     index.html, so a dark-mode reader never gets a white flash;
//   • the legacy 'theme' key is mirrored so older readers (mobile shell,
//     useDarkMode on the handwriting page) agree instead of re-resolving.
// ============================================================

export const WORKSPACE_THEME_KEY = 'niknote.workspace.theme';
/** Old key that the mobile shell and useDarkMode read. Kept in sync. */
export const LEGACY_THEME_KEY = 'theme';

export type ThemePref = 'light' | 'dark' | 'system';
export type Theme = 'light' | 'dark';

/** The dark-mode media query, or null where it does not exist (SSR, old engines). */
function prefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function readThemePref(): ThemePref {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = localStorage.getItem(WORKSPACE_THEME_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
    // Fall back to the legacy key so a reader who chose dark on the phone
    // shell before this module existed does not get flipped back to light.
    const legacy = localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy === 'dark' || legacy === 'light') return legacy;
  } catch {
    /* storage blocked — fall through to system */
  }
  return 'system';
}

export function resolveTheme(pref: ThemePref): Theme {
  if (pref !== 'system') return pref;
  return prefersDark() ? 'dark' : 'light';
}

/**
 * Paint a resolved theme onto <html>.
 *
 * `data-nks-studio` is what the hand-written studio stylesheets key off;
 * `colorScheme` is what makes native form controls, scrollbars and the
 * caret agree with the page instead of staying white.
 */
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.nksStudio = theme === 'dark' ? 'midnight' : 'paper';
  root.style.colorScheme = theme;
}

/**
 * Persist a preference and paint it.
 *
 * Writes both keys in one place so they can never drift; a caller that sets
 * one and forgets the other is how the mobile shell and the desktop header
 * used to disagree about what theme the reader had chosen.
 */
export function setThemePref(pref: ThemePref): Theme {
  const theme = resolveTheme(pref);
  try {
    localStorage.setItem(WORKSPACE_THEME_KEY, pref);
    localStorage.setItem(LEGACY_THEME_KEY, theme);
  } catch {
    /* the in-memory choice still applies for this session */
  }
  applyTheme(theme);
  return theme;
}
