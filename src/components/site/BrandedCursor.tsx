// ============================================================
// NikNote — branded cursor
//
// Design constraint that drives every line here: the *native* cursor is
// hidden only when we can draw a better one, and the drawn arrow lives
// at the pointer hotspot, so there is no lag and no offset click.
//
// States (see cursorStates in design-tokens):
//   default      arrow with a blue fold + tiny compass-star spark
//   interactive  coral ring opens around the arrow (links, buttons)
//   text         native caret, we simply get out of the way
//   drag         native grabbing cursor while a drag is in progress
//   loading      compass star turns (only during a real wait)
//
// Rules respected:
//   • off for touch/coarse pointers, keyboard nav, reduced motion
//   • never intercepts pointer events (z-index above, pointer-events none)
//   • a native-cursor fallback stays available through the data attribute
//     contract in niknote-site.css
// ============================================================

import React, { useEffect, useRef, useState } from 'react';

const SITE_SELECTOR = '.nks-site';

type CursorMode = 'default' | 'interactive' | 'text' | 'loading';

function canUseBrandedCursor(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  // Touch-first devices: never replace the finger.
  if (window.matchMedia('(pointer: coarse)').matches) return false;
  // Headless browsers and some desktop environments report `none`/`coarse`
  // for hover; only an explicitly non-fine primary pointer disqualifies us.
  if (window.matchMedia('(any-pointer: fine)').matches === false && window.matchMedia('(pointer: fine)').matches === false) return false;
  return true;
}

const CursorGlyph: React.FC = () => (
  <svg viewBox="0 0 30 30" aria-hidden focusable={false}>
    {/* coral ring, only for interactive targets */}
    <circle className="nks-cursor-ring" cx="3" cy="2" r="11" />
    {/* the arrow: ivory fill, thin black outline, blue fold */}
    <path
      className="nks-cursor-arrow"
      d="M3 1.6 L3 20.4 L7.9 15.9 L11.1 23.2 L14.6 21.7 L11.5 14.6 L18.3 14.2 Z"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path className="nks-cursor-blue" d="M3 1.6 L3 20.4 L7.9 15.9 L3 13.6 Z" opacity="0.9" />
    {/* compass-star spark: the brand's discovery mark, rotating on load */}
    <g className="nks-cursor-star">
      <path d="M24 1.2 L25.2 4.8 L28.8 6 L25.2 7.2 L24 10.8 L22.8 7.2 L19.2 6 L22.8 4.8 Z" />
    </g>
  </svg>
);

export const BrandedCursor: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<CursorMode>('default');
  const cursorRef = useRef<HTMLDivElement>(null);

  // A real mouse movement arms the cursor; until then (headless probes, pure
  // keyboard visitors, touch screens that report a fine pointer at startup)
  // the native cursor stays exactly as the browser drew it.
  useEffect(() => {
    if (enabled) return;
    const arm = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && canUseBrandedCursor()) setEnabled(true);
    };
    window.addEventListener('pointermove', arm, { passive: true });
    return () => window.removeEventListener('pointermove', arm);
  }, [enabled]);

  // Decide once (and re-decide if the pointer type or motion preference changes).
  useEffect(() => {
    const evaluate = () => {
      // Arm or disarm on capability changes. Arming here (not only in the
      // pointer listener) covers a mouse that was already over the page.
      if (canUseBrandedCursor()) setEnabled(true);
      else setEnabled(false);
    };
    evaluate();
    const mqPointer = window.matchMedia('(pointer: fine)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    mqPointer.addEventListener?.('change', evaluate);
    mqMotion.addEventListener?.('change', evaluate);
    return () => {
      mqPointer.removeEventListener?.('change', evaluate);
      mqMotion.removeEventListener?.('change', evaluate);
    };
  }, []);

  // Paint state on the site root and move the glyph with rAF.
  useEffect(() => {
    const site = document.querySelector<HTMLElement>(SITE_SELECTOR);
    if (!site) return;

    if (!enabled) {
      site.removeAttribute('data-nks-cursor');
      site.removeAttribute('data-nks-cursor-state');
      site.removeAttribute('data-nks-cursor-drag');
      return;
    }
    site.setAttribute('data-nks-cursor', 'on');
    site.setAttribute('data-nks-cursor-state', 'default');

    let frame = 0;
    let pendingX = -100;
    let pendingY = -100;
    let lastTarget: EventTarget | null = null;

    const paint = () => {
      frame = 0;
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${pendingX}px, ${pendingY}px, 0)`;
      }
    };

    const lastMode: CursorMode = 'default';
    const resolveMode = (target: EventTarget | null): CursorMode => {
      // The element under the pointer is the honest answer; the event target
      // can be the scroll container while a child sits under the cursor.
      const el = document.elementFromPoint(pendingX, pendingY) as Element | null;
      if (!el) return 'default';
      if (el.closest('[data-nks-cursor="loading"]')) return 'loading';
      if (el.closest('input, textarea, [contenteditable="true"], [data-nks-cursor="text"]')) return 'text';
      if (el.closest('a, button, [role="button"], [role="radio"], [role="tab"], summary, select, [data-nks-cursor="interactive"]')) return 'interactive';
      return 'default';
    };

    const onMove = (event: PointerEvent) => {
      pendingX = event.clientX;
      pendingY = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
      if (event.target !== lastTarget) {
        lastTarget = event.target;
        const next = resolveMode(event.target);  // hit-tested inside
        setMode(next);
        // documentElement is the only element that reliably receives pointer
        // events above the sticky header, so the state is re-derived from the
        // hovered target rather than cleared on container enter/leave.
        site.setAttribute('data-nks-cursor-state', next);

      }
    };
    const onDown = () => {
      if (cursorRef.current) cursorRef.current.style.scale = '0.9';
    };
    const onUp = () => {
      if (cursorRef.current) cursorRef.current.style.scale = '1';
    };
    // Real press-and-drag targets ask us for grab/grabbing; everything else
    // keeps the normal arrow so nothing feels sticky.
    const onDragStart = () => site.setAttribute('data-nks-cursor-drag', 'on');
    const onDragEnd = () => site.removeAttribute('data-nks-cursor-drag');

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('dragstart', onDragStart);
    window.addEventListener('dragend', onDragEnd);
    window.addEventListener('drop', onDragEnd);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('dragend', onDragEnd);
      window.removeEventListener('drop', onDragEnd);
      site.removeAttribute('data-nks-cursor');
      site.removeAttribute('data-nks-cursor-state');
      site.removeAttribute('data-nks-cursor-drag');
    };
  }, [enabled]);

  if (!enabled) return null;

  // While over a text field the glyph hides completely and the browser's own
  // caret takes over (the sheet's cursor is `text`), so nothing follows the
  // pointer over editable content.
  if (mode === 'text') return null;

  return (
    <div
      ref={cursorRef}
      className="nks-cursor"
      data-mode={mode}
      style={{ transform: 'translate3d(-100px, -100px, 0)' }}
    >
      <CursorGlyph />
    </div>
  );
};
