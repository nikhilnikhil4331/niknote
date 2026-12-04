// ============================================================
// MobileBack — the one back affordance for pages that render
// outside the phone shell.
//
// /study, /pdf-tools, /scan-notes and the rest are self-served routes: they do
// not mount MobileExperience, so they do not get its header or its navigation.
// On a phone that left the reader with no way back except the browser's own —
// and in an installed app there is no browser chrome at all.
//
// Behaviour:
//   · inside the app, `navigate(-1)` so the history is respected (a reader who
//     came from the wheel returns to the wheel, not to home)
//   · on a cold open with no history, it goes to the page's `to` (home by
//     default) instead of doing nothing, which is the usual bug in these
//     buttons
//   · 44x44 hit area, because a phone thumb is not a mouse cursor
//   · labelled for a screen reader, and the label says where it goes
// ============================================================

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MobileBackProps {
  /** Shown next to the arrow, e.g. "Home". Optional: the arrow alone is fine. */
  label?: string;
  /** Where to go when there is no in-app history to go back to. */
  to?: string;
  className?: string;
}

/**
 * True when the tab has somewhere of its own to go back to.
 *
 * `history.state.idx` is set by the History API for each entry the app itself
 * pushed; a cold load or a shared link starts at 0 or null. Checking it is the
 * difference between "go back" and "go nowhere".
 */
export function canGoBack(): boolean {
  if (typeof window === 'undefined') return false;
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  return typeof idx === 'number' ? idx > 0 : window.history.length > 1;
}

export const MobileBack: React.FC<MobileBackProps> = ({ label = 'Back', to = '/home', className }) => {
  const navigate = useNavigate();

  const onClick = () => {
    if (canGoBack()) navigate(-1);
    else navigate(to);
  };

  return (
    <button
      type="button"
      className={cn('nnm-back', className)}
      onClick={onClick}
      aria-label={label === 'Back' ? 'Go back' : `Go back to ${label}`}
      title={label === 'Back' ? 'Go back' : `Back to ${label}`}
    >
      <ArrowLeft size={16} strokeWidth={2.4} aria-hidden />
      {label && label !== 'Back' && <span>{label}</span>}
    </button>
  );
};

export default MobileBack;
