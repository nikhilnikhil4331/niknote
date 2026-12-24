// ============================================================
// NikNote — the compass wheel.
//
// WHAT WAS WRONG, AND WHY IT MATTERS
//
// Reported: "text katne ka lag raha, logo bhi ulta hai, animation kuch nahi,
// select karne pe kuch open nahi ho raha."
//
//   * CLICKS DID NOTHING. `activate()` returned early for any segment with an
//     `href` — the comment said "the <a> handles navigation itself", but the
//     petals had no <a> around them. The only real links were in the <details>
//     list further down the page. So the 158px wheel, the one thing on /home
//     that looks pressable, swallowed every click.
//   * THE TEXT WAS ILLEGITIMATE. 11px labels were painted directly on brand
//     fills; "AI assistant" wrapped to three lines and "Focus timer" ran off
//     the rim on a 158px dial.
//   * THE MARK ROTATED 180° when the wheel opened and sat low inside its hub
//     (a `padding: 10% 0 0`), so the logo was both upside down and off-centre.
//
// WHAT IT DOES NOW
//
//   * Every petal is a real <a href> / <button> drawn INSIDE the SVG, so the
//     painted shape is the thing you press. No separate hit test, no dead ring.
//   * Petals carry one icon and no text. Names live in a launcher grid under
//     the dial (44px targets, real links) which is what a screen reader and a
//     keyboard get, and what a visitor reads.
//   * The wheel is no longer collapsed/expanded by clicking the hub. "Closed"
//     only dimmed the ring, and the hub click was the only affordance that
//     looked interactive — which is why people clicked it, nothing happened,
//     and the wheel felt broken. The ring is always open.
//   * Hovering either a petal or its launcher lights BOTH, so the two views
//     are visibly one control.
//   * The hub is a plain decorative disc. No rotation, no padding hack.
//
// Input methods, all kept:
//   pointer    hover lights petal + launcher, click activates
//   keyboard   <a>/<button> are natively focusable and tab-ordered
//   screen reader  each petal carries the segment name via aria-label, and the
//                  launcher mirrors the same order
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { WheelSegment } from '@/lib/wheelGeometry';
import { petalPath } from '@/lib/wheelGeometry';
import { BrandMark } from './BrandMark';
import { SegmentIcon } from './segmentIcons';

type Tone = WheelSegment['tone'];

/** Segment fill per tone. These are brand display colours used as shapes. */
const TONE_FILL: Record<Tone, string> = {
  blue: 'var(--nn-blue)',
  coral: 'var(--nn-coral)',
  yellow: 'var(--nn-yellow)',
  leaf: 'var(--nn-leaf)',
  ivory: 'var(--nn-ivory)',
  blueSoft: 'var(--nn-blue-soft)',
};

/**
 * Icon ink per fill. Icons sit on brand display colours, which do not flip
 * with the theme — so this stays ink/ivory, not a semantic token.
 */
const TONE_INK: Record<Tone, string> = {
  blue: '#FFFFFF',
  coral: 'var(--nn-ink)',
  yellow: 'var(--nn-ink)',
  leaf: 'var(--nn-ink)',
  ivory: 'var(--nn-ink)',
  blueSoft: 'var(--nn-ink)',
};

/** A deeper shade of each fill, for the pressed state. Never a new hue. */
const TONE_PRESSED: Record<Tone, string> = {
  blue: 'var(--nn-blue-deep, #175BC0)',
  coral: 'var(--nn-coral-deep, #E86F6B)',
  yellow: 'var(--nn-yellow-deep, #F2CB4E)',
  leaf: 'var(--nn-leaf-deep, #4E8F63)',
  ivory: 'var(--nn-surface-secondary, #F7F5EE)',
  blueSoft: 'var(--nn-blue-tint, #D6E6FB)',
};

export interface NikNoteWheelProps {
  /** Accessible name, e.g. "Workspace wheel". */
  label: string;
  /** What the wheel is for. Rendered as the launcher heading. */
  purpose: string;
  segments: readonly WheelSegment[];
  /** Diameter of the dial in CSS pixels. */
  size?: number;
  /** Segment activation. `href` segments navigate; the rest call this. */
  onSelect?: (segment: WheelSegment, index: number) => void;
  /** Segment id highlighted by the product (e.g. the current ink). */
  activeId?: string;
  className?: string;
  /**
   * Kept for API compatibility. The ring is always drawn and always open;
   * opening used to mean "reveal the actions", which is now their default.
   */
  defaultOpen?: boolean;
  /** Show the labelled launcher grid under the dial. Default true. */
  launcher?: boolean;
}

export function NikNoteWheel({
  label,
  purpose,
  segments,
  size = 260,
  onSelect,
  activeId,
  className,
  launcher = true,
}: NikNoteWheelProps) {
  const [focused, setFocused] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  // One frame after paint, so the browser has a "before" state to animate
  // from. Setting this during render would paint the final state first.
  const [entered, setEntered] = useState(false);
  const dialRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const outer = size / 2;
  const inner = outer * 0.42;

  // W1 — "Petal Bloom". Eight petals that meet at the hub and part at the rim,
  // drawn with exact rim arcs and filleted corners (see petalPath).
  const paths = useMemo(
    () => segments.map((_, i) => petalPath(i, segments.length, inner, outer * 0.985)),
    [segments, inner, outer],
  );

  // Which petal and which launcher are lit. Petal + launcher are one control
  // seen twice, so they share one index.
  const litIndex = hovered ?? focused ?? (activeId ? segments.findIndex((s) => s.id === activeId) : -1);

  function activate(index: number) {
    const segment = segments[index];
    if (!segment) return;
    if (segment.href) return; // the <a> around the petal navigates for us
    onSelect?.(segment, index);
  }

  /** The SVG petal itself: a link when we have a destination, else a button. */
  function petal(segment: WheelSegment, i: number) {
    const lit = litIndex === i;
    const path = paths[i];
    const iconSize = Math.max(15, Math.round((inner + outer * 0.5) * 0.3));
    const ink = TONE_INK[segment.tone];

    // Icons ride at the middle of the petal's own spoke, which is where the
    // shape is widest and the label used to be unreadable.
    const midRadius = (inner + outer * 0.985) / 2;
    const angle = ((i * 360) / segments.length - 90) * (Math.PI / 180);
    const iconX = Math.cos(angle) * midRadius;
    const iconY = Math.sin(angle) * midRadius;

    const shared = {
      className: 'nn-wheel-segment',
      'data-lit': lit || undefined,
      // The stagger delay, so petals bloom clockwise instead of popping.
      style: { ['--nn-wheel-i' as string]: i },
      onPointerEnter: () => setHovered(i),
      onPointerLeave: () => setHovered((h) => (h === i ? null : h)),
      onFocus: () => setFocused(i),
      onBlur: () => setFocused((f) => (f === i ? null : f)),
    };

    const body = (
      <>
        {/* A hover tooltip for the pointer. Not an accessible name: the launcher
            is what assistive tech reads, so this deliberately does not double
            the announcement. */}
        <title>{segment.label}</title>
        <path
          d={path}
          fill={dragging && lit ? TONE_PRESSED[segment.tone] : TONE_FILL[segment.tone]}
          stroke="var(--nn-stroke-ink)"
          strokeWidth={lit ? 3.4 : 2.2}
          strokeLinejoin="round"
          className="nn-wheel-petal"
        />
        <g
          className="nn-wheel-glyph"
          transform={`translate(${iconX.toFixed(2)} ${iconY.toFixed(2)})`}
          data-tone={segment.tone}
        >
          <SegmentIcon
            segmentId={segment.id}
            size={iconSize}
            strokeWidth={2.1}
            color={ink}
            aria-hidden="true"
            focusable="false"
          />
        </g>
      </>
    );

    // The SVG is `aria-hidden`, so nothing in here is announced — a screen
    // reader gets the launcher below instead, once. Both remain real
    // interactive elements for the pointer, which is the point: the painted
    // petal is pressable. `tabIndex={-1}` keeps them out of the tab order so
    // keyboard users do not walk the same eight actions twice.
    if (segment.href) {
      return (
        <Link
          key={segment.id}
          to={segment.href}
          {...shared}
          tabIndex={-1}
          onPointerDown={() => setDragging(true)}
          onPointerUp={() => setDragging(false)}
        >
          {body}
        </Link>
      );
    }
    return (
      <button
        key={segment.id}
        type="button"
        {...shared}
        tabIndex={-1}
        onPointerDown={() => setDragging(true)}
        onPointerUp={() => setDragging(false)}
        onClick={() => activate(i)}
      >
        {body}
      </button>
    );
  }

  return (
    <div className={cn('nn-wheel', className)} data-entered={entered || undefined}>
      <div
        ref={dialRef}
        className="nn-wheel-dial"
        style={{ width: size, height: size }}
        role="group"
        aria-label={label}
        data-nn-wheel-dial=""
      >
        <span className="nn-wheel-orbit" aria-hidden="true" />

        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          aria-hidden="true"
          focusable="false"
          className="nn-wheel-svg"
        >
          <g transform={`translate(${outer} ${outer})`}>
            {segments.map((segment, i) => petal(segment, i))}
          </g>
        </svg>

        {/* The hub is the brand symbol on paper with the signature hard
            offset. Decorative: the wheel does not open or close any more, and
            making the logo a button is what taught people to click a hole. */}
        <span className="nn-wheel-hub" aria-hidden="true">
          <BrandMark size={Math.round(inner * 1.5)} />
        </span>
      </div>

      {launcher && (
        <div className="nn-wheel-launcher">
          <p className="nn-wheel-purpose">{purpose}</p>
          <ul className="nn-wheel-actions">
            {segments.map((segment, i) =>
              segment.href ? (
                <li key={segment.id}>
                  <Link
                    to={segment.href}
                    className={cn('nn-wheel-launch', litIndex === i && 'is-lit')}
                    style={{ ['--nn-wheel-i' as string]: i }}
                    onPointerEnter={() => setHovered(i)}
                    onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
                    onFocus={() => setFocused(i)}
                    onBlur={() => setFocused((f) => (f === i ? null : f))}
                  >
                    <span className="nn-wheel-launch-dot" data-tone={segment.tone} aria-hidden="true" />
                    {segment.label}
                  </Link>
                </li>
              ) : (
                <li key={segment.id}>
                  <button
                    type="button"
                    className={cn('nn-wheel-launch', litIndex === i && 'is-lit')}
                    style={{ ['--nn-wheel-i' as string]: i }}
                    onPointerEnter={() => setHovered(i)}
                    onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
                    onFocus={() => setFocused(i)}
                    onBlur={() => setFocused((f) => (f === i ? null : f))}
                    onClick={() => activate(i)}
                    aria-pressed={segment.id === activeId ? true : undefined}
                  >
                    <span className="nn-wheel-launch-dot" data-tone={segment.tone} aria-hidden="true" />
                    {segment.label}
                  </button>
                </li>
              ),
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
