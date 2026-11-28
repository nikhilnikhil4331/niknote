// ============================================================
// NikNote — site theme (Paper Studio / Midnight Studio / System)
//
// One external store, deliberately not per-component state: there are two
// theme controls on the page (nav bar and mobile panel) and the theme is
// painted on the site root. Local useState made the controls disagree with
// the page, so the store is the single source of truth.
//
// Deliberately separate from the app's `useDarkMode`:
//   • three preferences (light | dark | system), not a boolean
//   • writes data-nks-theme on the site root, never `.dark` on <html>,
//     so the editor and workspace keep the theme chosen there
//   • its own storage key, so a visitor can put the marketing page in
//     Midnight Studio without dark-moding their notes
//
// No flash: index.html resolves the stored preference before first paint
// (data-nks-boot-theme); React adopts the same value on mount.
// ============================================================

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { ThemeMode, ThemePreference } from '@/design-system/niknote';

export const SITE_THEME_KEY = 'niknote.site.theme';

interface SiteThemeSnapshot {
  preference: ThemePreference;
  systemDark: boolean;
  transitioning: boolean;
}

export function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(SITE_THEME_KEY);
    return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ThemeMode {
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}

let snapshot: SiteThemeSnapshot = {
  preference: typeof window === 'undefined' ? 'system' : readStoredPreference(),
  systemDark: typeof window === 'undefined' ? false : systemPrefersDark(),
  transitioning: false,
};

const listeners = new Set<() => void>();
let transitionTimer: number | null = null;
let mediaBound = false;

function emit() {
  for (const listener of listeners) listener();
}

function update(patch: Partial<SiteThemeSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

function bindMediaQuery() {
  if (mediaBound || typeof window === 'undefined' || !window.matchMedia) return;
  mediaBound = true;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (event: MediaQueryListEvent) => update({ systemDark: event.matches });
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else mq.addListener(onChange);
}

function subscribe(listener: () => void) {
  bindMediaQuery();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): SiteThemeSnapshot {
  return snapshot;
}

/** Persist and announce a new preference (called by the theme control). */
export function setSitePreference(next: ThemePreference) {
  if (snapshot.preference === next) {
    // Re-asserting the same preference should still close any open menu
    // state; nothing to persist.
    return;
  }
  try {
    window.localStorage.setItem(SITE_THEME_KEY, next);
  } catch {
    // Private mode: the in-memory preference still applies.
  }
  update({ preference: next, transitioning: true });
  if (transitionTimer) window.clearTimeout(transitionTimer);
  transitionTimer = window.setTimeout(() => update({ transitioning: false }), 320);
}

/** Test/QA helper: reset the store between renders. */
export function resetSiteThemeForTests(next?: Partial<SiteThemeSnapshot>) {
  snapshot = { preference: 'system', systemDark: false, transitioning: false, ...next };
  emit();
}

export interface SiteThemeState {
  preference: ThemePreference;
  theme: ThemeMode;
  transitioning: boolean;
  setPreference: (next: ThemePreference) => void;
}

export function useSiteTheme(): SiteThemeState {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const setPreference = useCallback((next: ThemePreference) => setSitePreference(next), []);

  // Adopt the pre-paint value when React mounts, so the first render after
  // hydration agrees with what the visitor already sees.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const boot = document.documentElement.getAttribute('data-nks-boot-theme');
    if (boot === 'dark' && !snapshot.systemDark) update({ systemDark: true });
    if (boot === 'light' && snapshot.systemDark) update({ systemDark: false });
    // Only on mount: later changes come from the store itself.
     
  }, []);

  return {
    preference: state.preference,
    theme: resolveTheme(state.preference, state.systemDark),
    transitioning: state.transitioning,
    setPreference,
  };
}
