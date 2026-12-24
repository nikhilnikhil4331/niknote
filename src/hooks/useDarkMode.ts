import { useState, useLayoutEffect, useCallback } from 'react';
import { readThemePref, resolveTheme, setThemePref } from '@/lib/theme';

/**
 * Light/dark toggle for surfaces that predate the studio preference.
 *
 * It used to own a private `'theme'` key, which is how the handwriting page
 * could disagree with the workspace header about what the reader had chosen.
 * It now reads and writes the one shared preference in `@/lib/theme`, so
 * toggling here moves the whole app and vice versa.
 */
export function useDarkMode() {
  const [isDark, setIsDark] = useState(() => resolveTheme(readThemePref()) === 'dark');

  useLayoutEffect(() => {
    // Re-read on mount: the boot script and useWorkspaceTheme may have moved
    // the preference since this state was initialised.
    setIsDark(resolveTheme(readThemePref()) === 'dark');
  }, []);

  const toggle = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      setThemePref(next ? 'dark' : 'light');
      return next;
    });
  }, []);

  return { isDark, toggle };
}
