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
 * SVG path for a single rounded petal.
 *
 * The W1 wheel is eight petals that touch at the hub and part at the rim, so a
 * petal is not a donut slice — its two long edges converge as they travel
 * outward and the outer edge is a wide, shallow arc rather than a chord. The
 * shape is drawn as a closed cubic loop with the same `round` distance applied
 * at the outer corners, which is what gives it the sticker look without
 * needing eight separate corner arcs.
 *
 * `round` is a fraction of the petal's own length, not a pixel count, so the
 * corner radius scales with the dial and the 158px home-page wheel looks the
 * same shape as the 260px one.
 */
export function petalPath(
  index: number,
  count: number,
  innerRadius: number,
  outerRadius: number,
  options: { spread?: number; round?: number } = {},
): string {
  if (count <= 0) return '';
  // spread: the half-angle of the outer edge, as a fraction of the slice's
  // own half-angle. Below 1 the petals part at the rim, which is what makes
  // them read as eight separate petals instead of one contiguous disc.
  const spread = options.spread ?? 0.94;
  const round = options.round ?? 0.34;

  const size = 360 / count;
  const centre = segmentAngle(index, count);
  const half = (size / 2) * spread;

  const mid = (innerRadius + outerRadius) / 2;
  const length = outerRadius - innerRadius;
  const r = length * round;

  const at = (angleDeg: number, radius: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: Math.cos(rad) * radius, y: Math.sin(rad) * radius };
  };
  const fmt = (p: { x: number; y: number }) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;

  // Shoulder points: where the petal leaves the hub, and where it reaches the
  // rim. The hub end is narrower than the rim end, so the petal widens out.
  const hubHalf = half * 0.52;
  const hubL = at(centre - hubHalf, innerRadius);
  const hubR = at(centre + hubHalf, innerRadius);
  const rimL = at(centre - half, outerRadius);
  const rimR = at(centre + half, outerRadius);

  // Control points for the long edges: pulled outward at the middle so the
  // sides bow instead of running straight, which is the difference between a
  // petal and a slice of pie.
  const bow = 0.16;
  const midL = at(centre - half * 0.86, mid);
  const midR = at(centre + half * 0.86, mid);
  const hubMid = at(centre, innerRadius);

  const ctrlL = {
    x: hubL.x + (midL.x - hubMid.x) * bow * 4,
    y: hubL.y + (midL.y - hubMid.y) * bow * 4,
  };
  const ctrlR = {
    x: hubR.x + (midR.x - hubMid.x) * bow * 4,
    y: hubR.y + (midR.y - hubMid.y) * bow * 4,
  };

  // Outer edge: a shallow arc through the rim, so the far end is curved.
  const rimMid = at(centre, outerRadius);

  return [
    `M ${fmt(hubL)}`,
    // left edge, bowing outward
    `C ${fmt(ctrlL)} ${fmt(midL)} ${fmt(rimL)}`,
    // rounded outer corner, then the outer arc
    `Q ${fmt(at(centre - half * 0.55, outerRadius + r * 0.5))} ${fmt(rimMid)}`,
    `Q ${fmt(at(centre + half * 0.55, outerRadius + r * 0.5))} ${fmt(rimR)}`,
    // right edge back to the hub
    `C ${fmt(midR)} ${fmt(ctrlR)} ${fmt(hubR)}`,
    // rounded hub end
    `Q ${fmt(at(centre + hubHalf * 0.55, innerRadius - r * 0.28))} ${fmt(at(centre, innerRadius - r * 0.36))}`,
    `Q ${fmt(at(centre - hubHalf * 0.55, innerRadius - r * 0.28))} ${fmt(hubL)}`,
    'Z',
  ].join(' ');
}
