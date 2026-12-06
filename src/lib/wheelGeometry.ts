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

/**
 * SVG path for a single petal.
 *
 * THE SHAPE. The W1 wheel is eight petals that meet at the hub and part at
 * the rim, so a petal is not a donut slice: its long edges converge as they
 * travel outward, and the outer edge is an EXACT arc on `outerRadius`, not a
 * chord that pokes through it.
 *
 * WHY THE ARC MATTERS. The first attempt drew the rim end as two quadratic
 * curves whose control points sat at `outerRadius + r * 0.5`. A quadratic
 * control point is a magnet, not a waypoint, but pulling it past the rim still
 * bulges the drawn curve outward — so eight petals each grew a small lobe at
 * the circumference and the dial read as scalloped. Now the rim is a true
 * `A` command at exactly `outerRadius`, and only the two corners are rounded,
 * with quadratic fillets that stay inside it. The silhouette is a circle.
 *
 * WHY `round` IS A FRACTION. It is a share of the petal's own length, so the
 * 158px home wheel and the 268px display wheel are the same shape at
 * different sizes, and neither needs a pixel constant.
 *
 * Geometry, in drawing order:
 *   1. left side, a cubic from the hub shoulder out to the filleted corner
 *   2. quadratic fillet across the corner
 *   3. the rim arc, clockwise
 *   4. quadratic fillet across the other corner
 *   5. right side, a cubic back to the hub
 *   6. the hub end, an arc at `innerRadius`
 */
export function petalPath(
  index: number,
  count: number,
  innerRadius: number,
  outerRadius: number,
  options: { spread?: number; round?: number; neck?: number } = {},
): string {
  if (count <= 0) return '';
  // Half-angle of the petal's rim edge as a fraction of the slice's own
  // half-angle. Below 1 the petals part at the rim instead of touching.
  const spread = options.spread ?? 0.95;
  // Corner fillet, as a fraction of the rim half-angle.
  const fillet = options.round ?? 0.14;
  // How wide the petal is where it meets the hub, against its rim width.
  const neck = options.neck ?? 0.46;

  const centre = segmentAngle(index, count);
  const half = (180 / count) * spread;
  const hubHalf = half * neck;
  const length = outerRadius - innerRadius;

  const at = (angleDeg: number, radius: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: Math.cos(rad) * radius, y: Math.sin(rad) * radius };
  };
  const fmt = (p: { x: number; y: number }) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;

  type Pt = { x: number; y: number };
  const cubicAt = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  };

  // Left side: hub shoulder -> rim corner, bowing outward as it travels.
  const l0 = at(centre - hubHalf, innerRadius);
  const l1 = at(centre - hubHalf - (half - hubHalf) * 0.16, innerRadius + length * 0.34);
  const l2 = at(centre - half + (half - hubHalf) * 0.12, innerRadius + length * 0.68);
  const l3 = at(centre - half, outerRadius);

  // Right side, mirrored.
  const r0 = at(centre + hubHalf, innerRadius);
  const r1 = at(centre + hubHalf + (half - hubHalf) * 0.16, innerRadius + length * 0.34);
  const r2 = at(centre + half - (half - hubHalf) * 0.12, innerRadius + length * 0.68);
  const r3 = at(centre + half, outerRadius);

  // The side stops a hair short of the corner so the fillet has a tangent to
  // meet; `0.945` of the cubic is close enough to the corner to be invisible
  // and far enough to leave room for the curve.
  const sideStop = 0.945;
  const lStop = cubicAt(l0, l1, l2, l3, sideStop);
  const rStop = cubicAt(r0, r1, r2, r3, sideStop);

  const lFil = at(centre - half + half * fillet, outerRadius);
  const rFil = at(centre + half - half * fillet, outerRadius);
  const arcSpan = half * 2 - half * fillet * 2;
  const largeArc = arcSpan > 180 ? 1 : 0;

  return [
    `M ${fmt(l0)}`,
    `C ${fmt(l1)} ${fmt(l2)} ${fmt(lStop)}`,
    `Q ${fmt(l3)} ${fmt(lFil)}`,
    `A ${outerRadius.toFixed(2)} ${outerRadius.toFixed(2)} 0 ${largeArc} 1 ${fmt(rFil)}`,
    `Q ${fmt(r3)} ${fmt(rStop)}`,
    `C ${fmt(r2)} ${fmt(r1)} ${fmt(r0)}`,
    `A ${innerRadius.toFixed(2)} ${innerRadius.toFixed(2)} 0 0 0 ${fmt(l0)}`,
    'Z',
  ].join(' ');
}
