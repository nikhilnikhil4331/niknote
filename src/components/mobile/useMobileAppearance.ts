import { useCallback, useLayoutEffect, useState } from 'react';
// Keys and resolution order come from @/lib/theme so this shell, the desktop
// header, the boot script and the handwriting page can never disagree about
// which key is authoritative.
import { LEGACY_THEME_KEY, WORKSPACE_THEME_KEY } from '@/lib/theme';

export { WORKSPACE_THEME_KEY };

export interface MobileAppearance {
  theme: 'light' | 'dark';
  color: string;
  layout: string;
  glass: boolean;
  animations: boolean;
  realPen: boolean;
}

const defaults: MobileAppearance = {
  theme: 'light',
  color: 'blue',
  layout: 'default',
  glass: true,
  animations: true,
  realPen: true,
};

function readStoredTheme(): 'light' | 'dark' {
  try {
    const pref = localStorage.getItem(WORKSPACE_THEME_KEY);
    if (pref === 'dark' || pref === 'light') return pref;
    if (pref === 'system') {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return localStorage.getItem(LEGACY_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function readAppearance(): MobileAppearance {
  if (typeof window === 'undefined') return defaults;
  try {
    const stored = JSON.parse(localStorage.getItem('niknote-mobile-appearance') || '{}');
    const legacyTheme = stored?.theme === 'dark' ? 'dark' : 'light';
    const resolved = readStoredTheme();
    // The app-wide Light/Dark preference is the single appearance source.
    const theme = localStorage.getItem(WORKSPACE_THEME_KEY)
      ? resolved
      : (localStorage.getItem(LEGACY_THEME_KEY) === 'dark' || (!localStorage.getItem(LEGACY_THEME_KEY) && legacyTheme === 'dark') ? 'dark' : 'light');
    return {
      ...defaults,
      ...stored,
      theme,
    };
  } catch {
    return defaults;
  }
}

export function useMobileAppearance() {
  const [appearance, setAppearance] = useState<MobileAppearance>(readAppearance);

  useLayoutEffect(() => {
    const dark = appearance.theme === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.nksStudio = dark ? 'midnight' : 'paper';
    try {
      // Write BOTH keys so the desktop shell (workspace preference) and the
      // legacy route-level theme hook agree on the very first frame.
      localStorage.setItem(WORKSPACE_THEME_KEY, dark ? 'dark' : 'light');
      localStorage.setItem(LEGACY_THEME_KEY, dark ? 'dark' : 'light');
      const { theme: _theme, ...nonThemePreferences } = appearance;
      localStorage.setItem('niknote-mobile-appearance', JSON.stringify(nonThemePreferences));
    } catch {
      // The theme remains active for this page even when storage is unavailable.
    }
  }, [appearance]);

  // Follow the OS live while the preference is 'system' (written by the
  // desktop theme control). Mobile itself always resolves to light/dark.
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    // jsdom and some embedded webviews return undefined from matchMedia;
    // a missing media query list simply means "no OS preference to follow".
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    if (!media) return;
    const onChange = () => {
      let pref: string | null = null;
      try { pref = localStorage.getItem(WORKSPACE_THEME_KEY); } catch { /* blocked */ }
      if (pref !== 'system') return;
      setAppearance((prev) => ({ ...prev, theme: media.matches ? 'dark' : 'light' }));
    };
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, []);

  const update = useCallback((patch: Partial<MobileAppearance>) => {
    setAppearance((previous) => ({
      ...previous,
      ...patch,
      theme: patch.theme === 'dark' ? 'dark' : patch.theme === 'light' ? 'light' : previous.theme,
    }));
  }, []);

  return {
    appearance,
    update,
    attributes: {
      'data-theme': appearance.theme,
      'data-color': appearance.color,
      'data-layout': appearance.layout,
      'data-glass': appearance.glass,
      'data-motion': appearance.animations,
    },
  };
}
