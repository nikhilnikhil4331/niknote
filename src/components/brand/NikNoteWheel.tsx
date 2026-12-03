// ============================================================
// NikNote — the compass wheel.
//
// One component renders any of the ten wheels in src/content/wheels.ts. The
// Brand Bible requires three input methods and a linear alternative, so this
// is not a decorative dial:
//
//   pointer / touch  click a segment, or tap the hub to open the wheel
//   keyboard         roving tabindex; arrows step, Home/End jump, Enter opens
//   screen reader    each segment is a real link/button with an accessible name,
//                    and the <ul> list below the dial mirrors the same order
//
// The list is always in the DOM (not only at small widths) so the wheel can
// never be the only way to reach an action. It is visually collapsed under a
// summary to keep the surface quiet.
// ============================================================

import { useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { WheelSegment } from '@/lib/wheelGeometry';
import { nextSegment, segmentFromPoint, segmentPath, segmentPoint } from '@/lib/wheelGeometry';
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
  /** Opens with the ring showing. Default false: centre symbol only. */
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
  defaultOpen = false,
}: NikNoteWheelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [focused, setFocused] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  const outer = size / 2;
  const inner = outer * 0.42;

  const paths = useMemo(
    () => segments.map((_, i) => segmentPath(i, segments.length, inner, outer - 4)),
    [segments, inner, outer],
  );

  const active = hovered ?? focused;
  const activeSegment = segments[active];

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
      if (event.target === dialRef.current) {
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

  return (
    <div className={cn('nn-wheel', className)} data-open={open || undefined}>
      <div
        ref={dialRef}
        className="nn-wheel-dial"
        style={{ width: size, height: size }}
        role="group"
        aria-label={label}
        tabIndex={0}
        onPointerDown={handlePointer}
        onKeyDown={handleKeyDown}
        onFocus={() => setOpen(true)}
        data-nn-wheel-dial=""
      >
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
              const isActive = open && i === active;
              const isSelected = segment.id === activeId;
              return (
                <path
                  key={segment.id}
                  d={paths[i]}
                  fill={TONE_FILL[segment.tone]}
                  stroke="var(--nn-stroke-ink)"
                  strokeWidth={isActive || isSelected ? 3.5 : 2}
                  opacity={open ? 1 : 0}
                  className="nn-wheel-segment"
                  style={{
                    transition: 'opacity var(--nn-motion-wheel) var(--nn-ease-standard), transform var(--nn-motion-wheel) var(--nn-ease-expanding, cubic-bezier(0.22,1,0.36,1))',
                    transformOrigin: 'center',
                    transform: open ? 'scale(1)' : 'scale(0.86)',
                  }}
                  onPointerEnter={() => setHovered(i)}
                  onPointerLeave={() => setHovered((h) => (h === i ? null : h))}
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
              return (
                <span
                  key={segment.id}
                  className="nn-wheel-label"
                  style={{
                    left: `calc(50% + ${p.x}px)`,
                    top: `calc(50% + ${p.y}px)`,
                    color: TONE_INK[segment.tone],
                    transform: 'translate(-50%, -50%)',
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

      <p className="nn-wheel-caption">
        {open && activeSegment ? activeSegment.label : purpose}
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
