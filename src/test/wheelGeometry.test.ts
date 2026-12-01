import { describe, expect, it } from 'vitest';
import {
  compassLabel,
  nextSegment,
  normaliseAngle,
  segmentAngle,
  segmentFromPoint,
  segmentPath,
  segmentPoint,
} from '@/lib/wheelGeometry';

describe('wheel angles', () => {
  it('normalises any angle into [0, 360)', () => {
    expect(normaliseAngle(0)).toBe(0);
    expect(normaliseAngle(360)).toBe(0);
    expect(normaliseAngle(-90)).toBe(270);
    expect(normaliseAngle(450)).toBe(90);
    expect(normaliseAngle(-1)).toBe(359);
  });

  it('places an eight-segment wheel on the compass directions', () => {
    // Segment 0 is north; the rest step 45deg clockwise.
    expect(segmentAngle(0, 8)).toBe(0);
    expect(segmentAngle(1, 8)).toBe(45);
    expect(segmentAngle(2, 8)).toBe(90); // east
    expect(segmentAngle(4, 8)).toBe(180); // south
    expect(segmentAngle(7, 8)).toBe(315); // north-west
  });

  it('puts segment 0 (north) directly above the centre in screen space', () => {
    const p = segmentPoint(0, 8, 100);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(-100, 6); // y is negative above the centre
  });

  it('puts east to the right and south below', () => {
    expect(segmentPoint(2, 8, 100).x).toBeCloseTo(100, 6);
    expect(segmentPoint(2, 8, 100).y).toBeCloseTo(0, 6);
    expect(segmentPoint(4, 8, 100).y).toBeCloseTo(100, 6);
  });

  it('describes an eight-segment wheel with compass names only', () => {
    expect(compassLabel(0, 8)).toBe('north');
    expect(compassLabel(2, 8)).toBe('east');
    expect(compassLabel(7, 8)).toBe('north-west');
    // Other counts must not claim a compass direction they do not have.
    expect(compassLabel(0, 6)).toMatch(/segment 1 of 6/);
  });
});

describe('hit testing', () => {
  it('maps a pointer above the centre to segment 0', () => {
    expect(segmentFromPoint(0, -50, 8)).toBe(0);
  });

  it('maps a pointer to the right to segment 2 (east)', () => {
    expect(segmentFromPoint(50, 0, 8)).toBe(2);
  });

  it('maps a pointer straight down to segment 4 (south)', () => {
    expect(segmentFromPoint(0, 50, 8)).toBe(4);
  });

  it('resolves every one of the eight compass directions', () => {
    const cases: Array<[number, number, number]> = [
      [0, -1, 0], // north
      [1, -1, 1], // north-east
      [1, 0, 2], // east
      [1, 1, 3], // south-east
      [0, 1, 4], // south
      [-1, 1, 5], // south-west
      [-1, 0, 6], // west
      [-1, -1, 7], // north-west
    ];
    for (const [x, y, expected] of cases) {
      expect(segmentFromPoint(x * 40, y * 40, 8)).toBe(expected);
    }
  });

  it('never returns a segment for a click inside the centre hub', () => {
    // The hub holds the brand symbol; clicking it must not fire a random action.
    expect(segmentFromPoint(0, -5, 8, 40)).toBeNull();
    expect(segmentFromPoint(4, 4, 8, 40)).toBeNull();
  });

  it('returns null exactly at the centre instead of guessing', () => {
    expect(segmentFromPoint(0, 0, 8)).toBeNull();
  });

  it('handles a single-segment wheel without dividing by zero', () => {
    expect(segmentFromPoint(0, -50, 1)).toBe(0);
    expect(segmentFromPoint(30, 40, 1)).toBe(0);
  });

  it('round-trips: the point at each segment centre hits that segment', () => {
    for (const count of [3, 4, 6, 8, 10, 12]) {
      for (let i = 0; i < count; i++) {
        const p = segmentPoint(i, count, 100);
        expect(segmentFromPoint(p.x, p.y, count), `count ${count} segment ${i}`).toBe(i);
      }
    }
  });
});

describe('keyboard stepping', () => {
  it('moves clockwise on ArrowRight and ArrowDown', () => {
    expect(nextSegment(0, 8, 'ArrowRight')).toBe(1);
    expect(nextSegment(0, 8, 'ArrowDown')).toBe(1);
  });

  it('moves anticlockwise on ArrowLeft and ArrowUp', () => {
    expect(nextSegment(0, 8, 'ArrowLeft')).toBe(7);
    expect(nextSegment(0, 8, 'ArrowUp')).toBe(7);
  });

  it('wraps in both directions instead of stopping at an edge', () => {
    expect(nextSegment(7, 8, 'ArrowRight')).toBe(0);
    expect(nextSegment(0, 8, 'ArrowLeft')).toBe(7);
  });

  it('jumps to the first and last segment with Home and End', () => {
    expect(nextSegment(5, 8, 'Home')).toBe(0);
    expect(nextSegment(2, 8, 'End')).toBe(7);
  });
});

describe('segment paths', () => {
  it('emits one closed donut subpath per segment', () => {
    const d = segmentPath(0, 8, 60, 140);
    expect(d.startsWith('M ')).toBe(true);
    expect(d).toContain('A 140 140');
    expect(d).toContain('A 60 60');
    expect(d.endsWith('Z')).toBe(true);
  });

  it('leaves a visible gap so adjacent segments are distinguishable', () => {
    // Without a gap, two same-tone neighbours read as one arc.
    const d = segmentPath(0, 8, 60, 140);
    expect(d).toContain('A 140 140 0 0 1'); // 45deg segment, small-arc flag
  });

  it('returns an empty path for a wheel with no segments', () => {
    expect(segmentPath(0, 0, 60, 140)).toBe('');
  });
});
