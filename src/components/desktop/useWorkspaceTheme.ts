// ============================================================
// NikNote 2.0 — workspace theme (Paper Studio / Midnight Studio)
//
// The marketing site keeps its own scoped preference; the desktop
// application gets one honest, shared preference here:
//   light   → Paper Studio   (warm ivory)
//   dark    → Midnight Studio (cool charcoal)
//   system  → follows the OS, live
//
// Rules:
// • one storage key ('niknote.workspace.theme') — no competing keys;
// • the OS preference is honoured every time while 'system' is set;
// • the `dark` class on <html> is the single paint switch, because
//   Tailwind's dark variants and the mobile shell both read it;
// • useLayoutEffect avoids a flash of the wrong studio on reload;
// • no listeners leak between mounts.
// ============================================================

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { WORKSPACE_THEME_KEY } from '@/components/mobile/useMobileAppearance';

export type WorkspaceThemePref = 'light' | 'dark' | 'system';
export type WorkspaceTheme = 'light' | 'dark';

const KEY = WORKSPACE_THEME_KEY;
/** Legacy key that the mobile shell + useDarkMode read. Kept in sync. */
const LEGACY_KEY = 'theme';

const mq = () =>
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

export function readThemePref(): WorkspaceThemePref {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    /* storage blocked — fall through */
  }
  return 'system';
}

export function resolveTheme(pref: WorkspaceThemePref): WorkspaceTheme {
  if (pref !== 'system') return pref;
  return mq()?.matches ? 'dark' : 'light';
}

/** Paint the resolved theme onto <html>. Exported for the pre-paint init script. */
export function applyTheme(theme: WorkspaceTheme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.nksStudio = theme === 'dark' ? 'midnight' : 'paper';
  root.style.colorScheme = theme;
}

export function useWorkspaceTheme() {
  const [pref, setPrefState] = useState<WorkspaceThemePref>(readThemePref);
  const [theme, setTheme] = useState<WorkspaceTheme>(() => resolveTheme(readThemePref()));

  // Paint before the browser shows the frame (no wrong-studio flash).
  useLayoutEffect(() => {
    const next = resolveTheme(pref);
    setTheme(next);
    applyTheme(next);
  }, [pref]);

  // Live-follow the OS while 'system' is selected.
  useEffect(() => {
    const media = mq();
    if (!media) return;
    const onChange = () => {
      if (pref !== 'system') return;
      const next = resolveTheme('system');
      setTheme(next);
      applyTheme(next);
    };
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, [pref]);

  const setPref = useCallback((next: WorkspaceThemePref) => {
    setPrefState(next);
    try {
      localStorage.setItem(KEY, next);
      // Mirror the resolved value to the legacy key so the mobile shell and
      // any route-level hook agree immediately instead of re-resolving.
      localStorage.setItem(LEGACY_KEY, resolveTheme(next));
    } catch {
      /* the in-memory choice still applies for this session */
    }
  }, []);

  /** Cycle for the header control: light → dark → system → light */
  const cycle = useCallback(() => {
    setPref(pref === 'light' ? 'dark' : pref === 'dark' ? 'system' : 'light');
  }, [pref, setPref]);

  return { pref, theme, setPref, cycle };
}
