// ============================================================
// NikNote 2.0 — workspace theme hook.
//
// This used to own the theme logic. It now reads from `@/lib/theme`, which is
// what makes the preference global: the same keys, the same paint function and
// the same OS listener are shared by every route instead of only by
// DesktopShell. What stays here is the React shape the header control needs
// (pref / theme / setPref / cycle) and the live-follows-OS behaviour.
// ============================================================

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  applyTheme,
  readThemePref,
  resolveTheme,
  setThemePref,
  type Theme,
  type ThemePref,
} from '@/lib/theme';

export type WorkspaceThemePref = ThemePref;
export type WorkspaceTheme = Theme;

export { applyTheme, readThemePref, resolveTheme };

const mq = () =>
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

export function useWorkspaceTheme() {
  const [pref, setPrefState] = useState<ThemePref>(readThemePref);
  const [theme, setTheme] = useState<Theme>(() => resolveTheme(readThemePref()));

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

  const setPref = useCallback((next: ThemePref) => {
    setPrefState(next);
    setTheme(setThemePref(next));
  }, []);

  /** Cycle for the header control: light → dark → system → light */
  const cycle = useCallback(() => {
    setPref(pref === 'light' ? 'dark' : pref === 'dark' ? 'system' : 'light');
  }, [pref, setPref]);

  return { pref, theme, setPref, cycle };
}
