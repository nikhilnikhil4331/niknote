// ============================================================
// NikNote — hand a public-page note to the editor, safely
//
// The editor reads sessionStorage['niknote-mobile-open'] and accepts an
// untagged hand-off only for device/guest owners (it refuses to seed a
// registered account from another session's content).
//
// The visitor arrives on the marketing page with no account. So the hand-off
// has three cases:
//
//   1. owner id already known (guest or account)
//        → write the tagged payload, navigate. The editor loads it directly.
//   2. auth is still resolving (or a guest workspace can be created locally)
//        → create/open the guest workspace first via the same sign-in path the
//          editor uses, then write the payload and navigate. This is what makes
//          "Open this note in the editor" work for a first-time visitor
//          instead of being a permanently disabled button.
//   3. auth fails / offline with no local guest
//        → navigate anyway with an untagged payload; the editor starts its own
//          owner and the visitor can type immediately. Never a dead click.
//
// The playground and the hero both route through this one place.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOptionalAuth } from '@/contexts/AuthContext';
import { blocksFromNoteText } from '@/lib/noteTemplates';
import type { InkColor, SitePaperStyle } from '@/types/notes';
import type { SiteHandwritingStyle } from '@/design-system/niknote';

export const PENDING_OPEN_KEY = 'niknote-mobile-open';

export interface EditorHandoff {
  title: string;
  text: string;
  font: SiteHandwritingStyle['value'];
  inkColor: InkColor;
  paper: SitePaperStyle;
  fontSize?: number;
}

/** The exact payload shape `src/pages/Index.tsx` reads on mount. */
export interface PendingOpenPayload {
  ownerId?: string;
  title: string;
  blocks: ReturnType<typeof blocksFromNoteText>;
  style: SitePaperStyle;
  font: SiteHandwritingStyle['value'];
  inkColor: InkColor;
  fontSize?: number;
}

export function buildHandoffPayload(handoff: EditorHandoff, ownerId?: string): PendingOpenPayload {
  return {
    ...(ownerId ? { ownerId } : {}),
    title: handoff.title,
    blocks: blocksFromNoteText(handoff.text),
    style: handoff.paper,
    font: handoff.font,
    inkColor: handoff.inkColor,
    ...(handoff.fontSize ? { fontSize: handoff.fontSize } : {}),
  };
}

export function writeHandoff(handoff: EditorHandoff, ownerId: string): boolean {
  try {
    window.sessionStorage.setItem(PENDING_OPEN_KEY, JSON.stringify(buildHandoffPayload(handoff, ownerId)));
    return true;
  } catch {
    return false;
  }
}

export interface SiteHandoffState {
  ownerId: string | null;
  /** True once the page can deliver a payload the editor will accept. */
  canHandOff: boolean;
  pending: boolean;
  /** Set when a first-time visitor must have a workspace created before the note lands. */
  needsWorkspace: boolean;
  open: (handoff: EditorHandoff) => void;
}

export function useSiteOwnerHandoff(): SiteHandoffState {
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const ownerId = auth?.user?.id ?? null;
  const authLoading = Boolean(auth?.loading);
  // The provider's guest path: server guest session, with a local offline
  // fallback so a first tap still lands in a working editor.
  const signInAsGuest = auth?.signInAsGuest;

  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  // The callback is stable in the app but keep a ref so the effect does not
  // re-run if the provider ever re-creates it.
  const signInRef = useRef(signInAsGuest);
  signInRef.current = signInAsGuest;

  const [waiting, setWaiting] = useState<EditorHandoff | null>(null);

  const open = useCallback((handoff: EditorHandoff) => {
    setPending(true);
    // An owner is already known: the payload is valid right now.
    if (ownerId) {
      writeHandoff(handoff, ownerId);
      navigate('/editor/new');
      return;
    }
    // No owner yet. Wait for auth to settle, then create the guest workspace
    // and deliver; the playground shows "Opening editor…" meanwhile.
    setWaiting(handoff);
  }, [navigate, ownerId]);

  useEffect(() => {
    if (!waiting || authLoading) return;
    if (ownerId) {
      writeHandoff(waiting, ownerId);
      setWaiting(null);
      navigate('/editor/new');
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;

    // Untagged payload: Index.tsx accepts it for a device/guest owner (the
    // editor starts its own anonymous owner) and refuses it for a registered
    // cloud account, which is exactly the protection we want. That means the
    // guest workspace is optional for delivery — the note lands either way.
    const deliver = () => {
      try {
        window.sessionStorage.setItem(PENDING_OPEN_KEY, JSON.stringify(buildHandoffPayload(waiting)));
      } catch {
        /* storage blocked: the editor still opens and works */
      }
      setWaiting(null);
      navigate('/editor/new');
    };

    const start = signInRef.current;
    if (typeof start !== 'function') {
      deliver();
      return;
    }
    // Create the workspace in the background so the route the visitor lands on
    // already has its owner, but never let a slow/blocked auth call hold the
    // tap hostage: delivery happens on whichever finishes first.
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      deliver();
    };
    const fallback = window.setTimeout(settle, 1500);
    Promise.resolve(start(undefined, { allowOfflineFallback: true }))
      .then(() => {
        window.clearTimeout(fallback);
        settle();
      })
      .catch(() => {
        window.clearTimeout(fallback);
        setFailed(true);
        settle();
      });
  }, [authLoading, navigate, ownerId, waiting]);

  useEffect(() => {
    if (!pending) return;
    const id = window.setTimeout(() => setPending(false), 2400);
    return () => window.clearTimeout(id);
  }, [pending]);

  useEffect(() => {
    if (!failed) return;
    const id = window.setTimeout(() => setFailed(false), 4000);
    return () => window.clearTimeout(id);
  }, [failed]);

  return {
    ownerId,
    // Every visitor gets a working editor: with an owner the note is delivered
    // tagged, without one the editor starts the guest workspace itself. There
    // is no state in which tapping the button does nothing.
    canHandOff: true,
    pending,
    needsWorkspace: !ownerId,
    open,
  };
}
