// ============================================================
// NikNote — wheel geometry.
//
// The wheel is the compass star turned into an interaction system. These are
// the pure maths: segment angles, hit testing and keyboard stepping. Keeping
// them out of the component means the parts that are easy to get wrong
// (a 361-degree rounding wrap, a pointer exactly on a boundary, a wheel with
// one segment) are testable without a DOM.
//
// Angles are measured clockwise from north (12 o'clock), matching the way the
// brand spec names segments: north, north-east, east, south-east, ...
// ============================================================

/** Clockwise angle from north, in degrees, normalised to [0, 360). */
export function normaliseAngle(deg: number): number {
  const a = deg % 360;
  return a < 0 ? a + 360 : a;
}

/** Compass label for an index around a wheel of `count` segments. */
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export function compassLabel(index: number, count: number): string {
  if (count === COMPASS.length) return COMPASS[index];
  // For other counts fall back to a plain ordinal, which is still readable
  // to a screen reader and never claims a direction the wheel does not have.
  return `segment ${index + 1} of ${count}`;
}

export interface WheelSegment {
  id: string;
  label: string;
  /** Brand role, resolved to a token by the component. */
  tone: 'blue' | 'coral' | 'yellow' | 'leaf' | 'ivory' | 'blueSoft';
  href?: string;
}

/**
 * Angular centre of segment `index`, in degrees clockwise from north.
 * Segment 0 is centred on north so an eight-segment wheel lands on the eight
 * compass directions, which is what the brand spec describes.
 */
export function segmentAngle(index: number, count: number): number {
  if (count <= 0) return 0;
  return normaliseAngle((index * 360) / count);
}

/**
 * Centre point of a segment on a circle of `radius`, relative to the wheel
 * centre. CSS/SVG coordinate space: +x right, +y down.
 */
export function segmentPoint(index: number, count: number, radius: number): { x: number; y: number } {
  const rad = ((segmentAngle(index, count) - 90) * Math.PI) / 180;
  return { x: Math.cos(rad) * radius, y: Math.sin(rad) * radius };
}

/**
 * Which segment a pointer at (dx, dy) from the wheel centre falls in.
 * Returns null inside the dead zone (the centre hub) so a click on the
 * symbol never activates a random segment.
 */
export function segmentFromPoint(
  dx: number,
  dy: number,
  count: number,
  innerRadius = 0,
): number | null {
  if (count <= 0) return null;
  const distance = Math.hypot(dx, dy);
  if (distance < innerRadius) return null;
  if (distance === 0) return null; // exactly on the hub: no segment
  // atan2 with x,y gives the clockwise angle from north directly.
  const angle = normaliseAngle((Math.atan2(dy, dx) * 180) / Math.PI + 90);
  const size = 360 / count;
  // Half-segment offset so that segment 0 is centred on 0deg, not straddling it.
  return Math.floor(normaliseAngle(angle + size / 2) / size) % count;
}

/**
 * Keyboard stepping. Arrow keys move by one segment, Home/End jump to the
 * ends, and the result wraps — a radial control that stops at the edge feels
 * broken when it is drawn as a closed ring.
 */
export function nextSegment(
  current: number,
  count: number,
  key: 'ArrowRight' | 'ArrowDown' | 'ArrowLeft' | 'ArrowUp' | 'Home' | 'End',
): number {
  if (count <= 0) return 0;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return current;
  }
}

/**
 * SVG path for a donut segment. Drawn rather than rotated so that the visual
 * and the hit test agree exactly at every angle.
 */
export function segmentPath(
  index: number,
  count: number,
  innerRadius: number,
  outerRadius: number,
): string {
  if (count <= 0) return '';
  const size = 360 / count;
  const gap = Math.min(1.5, size * 0.08); // visual separation, in degrees
  const start = segmentAngle(index, count) - size / 2 + gap / 2;
  const end = segmentAngle(index, count) + size / 2 - gap / 2;
  const point = (angleDeg: number, r: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return `${(Math.cos(rad) * r).toFixed(2)} ${(Math.sin(rad) * r).toFixed(2)}`;
  };
  const largeArc = end - start > 180 ? 1 : 0;
  return [
    `M ${point(start, outerRadius)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${point(end, outerRadius)}`,
    `L ${point(end, innerRadius)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${point(start, innerRadius)}`,
    'Z',
  ].join(' ');
}
