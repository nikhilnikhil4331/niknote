// ============================================================
// NikNote 2.0 — workspace preferences
//
// Two persisted, purely visual preferences that belong to the
// workspace (not the account):
//
//   density  'comfortable' | 'compact'  — same design, less air
//   cursor   'compass'     | 'system'   — the NikNote Compass
//                                         Pointer, or the OS cursor
//
// The cursor is CSS-only (an inline SVG data URI), so there is no
// JS listener, no frame loop and therefore no lag. It is never
// applied to text fields, on touch-only devices, or when the user
// asks for the system cursor — all three are hard requirements.
// ============================================================

import { useCallback, useEffect, useState } from 'react';

export type Density = 'comfortable' | 'compact';
export type CursorStyle = 'compass' | 'system';

const DENSITY_KEY = 'niknote.desktop.density';
const CURSOR_KEY = 'niknote.desktop.cursor';

function read<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return allowed.includes(raw as T) ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preferences are non-essential; never block the workspace on storage.
  }
}

/**
 * True only for devices whose primary pointer is a finger.
 *
 * `(hover: none)` alone is too eager — some headless/embedded browsers report
 * no hover while still driving a mouse — so require an actual coarse pointer.
 * A phone or tablet always reports `pointer: coarse`.
 */
function isTouchPrimary(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export function useWorkspacePreferences() {
  const [density, setDensityState] = useState<Density>(() =>
    read<Density>(DENSITY_KEY, 'comfortable', ['comfortable', 'compact']),
  );
  const [cursor, setCursorState] = useState<CursorStyle>(() =>
    read<CursorStyle>(CURSOR_KEY, 'compass', ['compass', 'system']),
  );
  const [touch, setTouch] = useState(() => isTouchPrimary());

  // Re-evaluate on rotation / device-mode changes (e.g. tablet + trackpad).
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    let media: MediaQueryList | undefined;
    try {
      media = window.matchMedia('(pointer: coarse)');
    } catch {
      return;
    }
    if (!media) return;
    const onChange = () => setTouch(Boolean(media?.matches));
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, []);

  const setDensity = useCallback((next: Density) => {
    setDensityState(next);
    write(DENSITY_KEY, next);
  }, []);

  const setCursor = useCallback((next: CursorStyle) => {
    setCursorState(next);
    write(CURSOR_KEY, next);
  }, []);

  // The compass pointer is opt-out and never runs on touch-only devices.
  const compassOn = cursor === 'compass' && !touch;

  return { density, setDensity, cursor, setCursor, compassOn, touch };
}
