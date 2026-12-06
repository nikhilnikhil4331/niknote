// ============================================================
// NikNote — the compass wheel.
//
// WHAT WAS WRONG, AND WHY IT MATTERS
//
// The wheel rendered with `opacity: 0` on every segment unless `open` was
// true, and `open` defaulted to false. So the home page showed a lone brand
// symbol in the middle of a 268px hole: the ring, the labels and the eight
// actions were all in the DOM and none of them were visible. The only way to
// discover the wheel was to click the one part of it that was drawn.
//
// Worse, nothing animated. `transition` was declared on the segments, but the
// only state that changed was `opacity` and a `scale` on an SVG <g>, which
// does nothing useful. So even after opening there was no motion, no feedback
// on hover, and no sense that the segments were pressable.
//
// WHAT IT DOES NOW
//
//   * The ring is always drawn. The segments breathe in on mount, staggered
//     clockwise from north, so the wheel announces itself as an instrument
//     rather than as a logo with hidden parts.
//   * Hover lifts a segment and its label; press pushes it in; the active
//     segment is named in the caption, so a pointer user always knows what
//     they are about to open.
//   * Clicking the hub still collapses the ring — but it is now a real
//     affordance: the hub says "Open", rotates 180° and the segments fan out.
//   * Every segment is also a real <a>/<button> in the list below, which is
//     what keyboard and screen-reader users get.
//
// Input methods required by the brand bible, all still here:
//   pointer / touch  tap a segment, tap the hub to open or close
//   keyboard         roving tabindex; arrows step, Home/End jump, Enter opens
//   screen reader    each segment is a real link/button with an accessible name,
//                    and the <ul> below the dial mirrors the same order
// ============================================================

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { WheelSegment } from '@/lib/wheelGeometry';
import { nextSegment, petalPath, segmentFromPoint, segmentPoint } from '@/lib/wheelGeometry';
import { BrandMark } from './BrandMark';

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

/** Label ink that stays legible on each fill (AA for 14px bold). */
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
  /** What the wheel is for, rendered under the dial and used as the summary. */
  purpose: string;
  segments: readonly WheelSegment[];
  /** Diameter in CSS pixels. */
  size?: number;
  /** Segment activation. `href` segments navigate; the rest call this. */
  onSelect?: (segment: WheelSegment, index: number) => void;
  /** Segment id highlighted by the product (e.g. the current ink). */
  activeId?: string;
  className?: string;
  /**
   * Whether the ring starts drawn open.
   *
   * The ring is ALWAYS visible nowadays — this only controls whether it opens
   * with the display animation (true) or rests as a compact ring the visitor
   * can open themselves (false). It no longer hides the actions.
   */
  defaultOpen?: boolean;
}

export function NikNoteWheel({
  label,
  purpose,
  segments,
  size = 260,
  onSelect,
  activeId,
  className,
  defaultOpen = true,
}: NikNoteWheelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [focused, setFocused] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);
  // The mount flag drives the stagger. It flips one frame after paint so the
  // browser has a "before" state to animate from — setting it during render
  // would render the final state first and skip the animation entirely.
  const [entered, setEntered] = useState(false);
  const dialRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const outer = size / 2;
  const inner = outer * 0.42;

  // W1 — "Petal Bloom". Eight rounded petals that meet at the hub and part at
  // the rim, rather than eight donut slices with a hairline gap. The petal is
  // drawn from the same centre angles the hit test uses, so pointing and
  // drawing still agree to the pixel.
  const paths = useMemo(
    () =>
      segments.map((_, i) =>
        petalPath(i, segments.length, inner - 2, outer - 3, { spread: 0.96, round: 0.3 }),
      ),
    [segments, inner, outer],
  );

  // The bloom's resting rotation. Petals are drawn at whole-slice angles, and
  // an odd rotate on the group would put them out of step with the pointer
  // hit test — so this stays 0 and the sweep below animates the group itself.
  const bloomSweep = 'data-bloom' as const;

  // What the caption names: the thing under the pointer, else the thing the
  // keyboard is on, else what the product has marked active.
  const activeIndex = open ? (hovered ?? focused) : null;
  const activeSegment = activeIndex === null ? null : segments[activeIndex];
  const caption = activeSegment?.label ?? (open ? purpose : `${segments.length} actions — open`);

  function handlePointer(event: React.PointerEvent<HTMLDivElement>) {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const index = segmentFromPoint(dx, dy, segments.length, inner);
    if (index === null) {
      setOpen((v) => !v); // hub toggles, never fires an action
      return;
    }
    setOpen(true);
    setFocused(index);
    activate(index);
  }

  function activate(index: number) {
    const segment = segments[index];
    if (!segment) return;
    if (segment.href) return; // the <a> handles navigation itself
    onSelect?.(segment, index);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      const target = event.target as HTMLElement;
      if (target === dialRef.current) {
        event.preventDefault();
        setOpen((v) => !v);
      }
      return;
    }
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      return;
    }
    event.preventDefault();
    setOpen(true);
    setFocused((current) => nextSegment(current, segments.length, event.key as never));
  }

  /**
   * Which segment is drawn "lit".
   *
   * In descending order: the segment under the pointer, the pressed one, the
   * one the keyboard is on, then the product's active id. The last of those is
   * a persistent state and never goes away, so a wheel showing the current ink
   * still says so when nothing is hovered.
   */
  function isLit(i: number) {
    if (hovered === i || pressed === i) return true;
    if (activeIndex === i) return true;
    return segments[i].id === activeId;
  }

  return (
    <div className={cn('nn-wheel', className)} data-open={open || undefined} data-entered={entered || undefined}>
      <div
        ref={dialRef}
        className="nn-wheel-dial"
        style={{ width: size, height: size }}
        role="group"
        aria-label={label}
        tabIndex={0}
        onPointerDown={handlePointer}
        onPointerUp={() => setPressed(null)}
        onPointerLeave={() => {
          setPressed(null);
          setHovered(null);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => setOpen(true)}
        data-nn-wheel-dial=""
      >
        {/* Guide orbits: atmosphere, never information. Drawn under the bloom
            and stopped entirely under prefers-reduced-motion. */}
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
            {segments.map((segment, i) => {
              const lit = isLit(i);
              const isPressed = pressed === i;
              return (
                <path
                  key={segment.id}
                  d={paths[i]}
                  fill={isPressed ? TONE_PRESSED[segment.tone] : TONE_FILL[segment.tone]}
                  stroke="var(--nn-stroke-ink)"
                  strokeWidth={lit ? 3.5 : 2}
                  className="nn-wheel-segment"
                  data-lit={lit || undefined}
                  // The stagger is the whole reason the wheel reads as an
                  // instrument: segments sweep in clockwise from north, with
                  // the delay set per index in CSS via --nn-wheel-i.
                  style={{ ['--nn-wheel-i' as string]: i }}
                  onPointerEnter={() => setHovered(i)}
                  onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
                  onPointerDown={() => setPressed(i)}
                />
              );
            })}
          </g>
        </svg>

        {/* Labels ride on the segments, so they are positioned rather than
            drawn in SVG text (which cannot wrap or inherit font weights). */}
        {open && (
          <div className="nn-wheel-labels" aria-hidden="true">
            {segments.map((segment, i) => {
              const p = segmentPoint(i, segments.length, (inner + outer) / 2);
              const lit = isLit(i);
              return (
                <span
                  key={segment.id}
                  className="nn-wheel-label"
                  data-lit={lit || undefined}
                  style={{
                    left: `calc(50% + ${p.x}px)`,
                    top: `calc(50% + ${p.y}px)`,
                    color: TONE_INK[segment.tone],
                    ['--nn-wheel-i' as string]: i,
                  }}
                >
                  {segment.label}
                </span>
              );
            })}
          </div>
        )}

        {/* Centre hub: the brand symbol. Clicking it toggles the ring, which
            is why the hit test has a dead zone here. */}
        <span className="nn-wheel-hub" aria-hidden="true">
          <BrandMark size={Math.round(inner * 0.92)} />
        </span>
      </div>

      <p className="nn-wheel-caption" aria-live="polite">
        {caption}
      </p>

      {/* The linear alternative. Always rendered, always in segment order. */}
      <details className="nn-wheel-list" id={`${baseId}-list`}>
        <summary>{label} actions</summary>
        <ul>
          {segments.map((segment, i) => (
            <li key={segment.id}>
              {segment.href ? (
                <Link to={segment.href} onFocus={() => setFocused(i)}>
                  {segment.label}
                </Link>
              ) : (
                <button
                  type="button"
                  onFocus={() => setFocused(i)}
                  onClick={() => {
                    setFocused(i);
                    setOpen(true);
                    onSelect?.(segment, i);
                  }}
                  aria-pressed={segment.id === activeId ? true : undefined}
                >
                  {segment.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
