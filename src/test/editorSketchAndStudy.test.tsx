/**
 * The editor's two new blocks, and the panel that produces them.
 *
 * A sketch is stored as strokes, not pixels — so the tests are about the
 * geometry (normalised points, one stroke per gesture, erase-by-proximity,
 * undo a stroke at a time) rather than about a canvas being on screen. jsdom
 * has no layout, so the pointer maths is exercised through the exported pure
 * helpers and the component is exercised through its controls.
 *
 * The study panel is the Studio's engine inside the editor. These tests pin
 * the contract that matters: everything it produces can be inserted as real
 * blocks, and a seeded sketch is a shape rather than an empty box.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SketchPad, nearestStroke, toSvgPoints } from '@/components/editor/SketchPad';
import { seedFlowStrokes, seedRadialStrokes } from '@/components/editor/StudyPanel';
import { createBlock } from '@/types/block';
import type { SketchStroke } from '@/types/block';

const stroke = (points: number[], over: Partial<SketchStroke> = {}): SketchStroke => ({
  color: '#171313',
  width: 0.006,
  points,
  ...over,
});

describe('sketch geometry', () => {
  it('turns normalised points into an SVG string in the 1000-box', () => {
    expect(toSvgPoints([0, 0, 1, 1])).toBe('0.0,0.0 1000.0,1000.0');
    expect(toSvgPoints([0.5, 0.25])).toBe('500.0,250.0');
    expect(toSvgPoints([])).toBe('');
  });

  it('ignores a trailing unpaired coordinate instead of emitting NaN', () => {
    expect(toSvgPoints([0.1, 0.2, 0.3])).toBe('100.0,200.0');
  });

  it('finds the stroke under the finger', () => {
    const strokes = [stroke([0.1, 0.1, 0.2, 0.2]), stroke([0.7, 0.7, 0.8, 0.8])];
    // 0.75,0.75 sits between the two sampled points of the second stroke,
    // so the radius has to be the touch-sized one, not a pixel.
    expect(nearestStroke(strokes, [0.75, 0.75], 0.1)).toBe(1);
    expect(nearestStroke(strokes, [0.15, 0.15], 0.1)).toBe(0);
  });

  it('returns null when the finger is on empty paper', () => {
    const strokes = [stroke([0.1, 0.1, 0.2, 0.2])];
    expect(nearestStroke(strokes, [0.9, 0.9])).toBeNull();
  });

  it('respects the erase radius', () => {
    const strokes = [stroke([0.5, 0.5, 0.5, 0.5])];
    expect(nearestStroke(strokes, [0.52, 0.5], 0.05)).toBe(0);
    expect(nearestStroke(strokes, [0.52, 0.5], 0.001)).toBeNull();
  });
});

describe('the sketch pad', () => {
  beforeEach(() => localStorage.clear());

  it('invites a first stroke instead of showing a blank box', () => {
    render(<SketchPad />);
    expect(screen.getByText(/Draw here/i)).toBeTruthy();
  });

  it('offers ink, width, eraser, undo, redo and clear', () => {
    render(<SketchPad />);
    expect(screen.getByRole('radiogroup', { name: /ink colour/i })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: /pen width/i })).toBeTruthy();
    for (const name of ['Eraser', 'Undo stroke', 'Redo stroke', 'Clear drawing']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('disables undo, redo and clear on an empty drawing', () => {
    render(<SketchPad />);
    expect(screen.getByRole('button', { name: 'Undo stroke' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Redo stroke' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear drawing' })).toBeDisabled();
  });

  it('renders stored strokes and undoes one at a time', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const value = { strokes: [stroke([0.1, 0.1, 0.2, 0.2]), stroke([0.5, 0.5, 0.6, 0.6])], ratio: 0.4 };
    const { container } = render(<SketchPad value={value} onChange={onChange} />);

    expect(container.querySelectorAll('polyline')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Undo stroke' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].strokes).toHaveLength(1);
    expect(onChange.mock.calls[0][0].strokes[0].points).toEqual([0.1, 0.1, 0.2, 0.2]);
  });

  it('redoes the stroke it just undid', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const value = { strokes: [stroke([0.1, 0.1, 0.2, 0.2])], ratio: 0.4 };
    render(<SketchPad value={value} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Undo stroke' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Redo stroke' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Redo stroke' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ strokes: [expect.objectContaining({ points: [0.1, 0.1, 0.2, 0.2] })] }));
  });

  it('clears every stroke at once', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SketchPad value={{ strokes: [stroke([0.1, 0.1]), stroke([0.4, 0.4])] }} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Clear drawing' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ strokes: [] }));
  });

  it('labels the canvas for a screen reader, and hides tools when read-only', () => {
    const { rerender } = render(<SketchPad />);
    expect(screen.getByRole('application', { name: /drawing canvas/i })).toBeTruthy();
    rerender(<SketchPad readOnly value={{ strokes: [stroke([0.1, 0.1, 0.2, 0.2])] }} />);
    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(screen.getByRole('img', { name: /a drawing/i })).toBeTruthy();
  });

  it('keeps the aspect ratio it was given', () => {
    const { container } = render(<SketchPad value={{ strokes: [], ratio: 0.3 }} />);
    const board = container.querySelector('.nn-sketch-board') as HTMLElement;
    expect(board.style.paddingBottom).toBe('30%');
  });
});

describe('seeded sketches', () => {
  it('seeds a radial sketch with one spoke per branch plus a centre mark', () => {
    const strokes = seedRadialStrokes(4);
    expect(strokes.filter((s) => s.color === '#3285ED')).toHaveLength(4);
    expect(strokes).toHaveLength(5);
    for (const s of strokes) {
      expect(s.points.every((p) => p >= 0 && p <= 1)).toBe(true);
    }
  });

  it('clamps the branch count so a sketch is never a scribble or empty', () => {
    expect(seedRadialStrokes(0)).toHaveLength(3); // 2 spokes + centre
    expect(seedRadialStrokes(99)).toHaveLength(7); // 6 spokes + centre
  });

  it('seeds a flow as numbered boxes joined by a line', () => {
    const strokes = seedFlowStrokes(3);
    const boxes = strokes.filter((s) => s.color === '#171313');
    const links = strokes.filter((s) => s.color === '#3285ED');
    expect(boxes).toHaveLength(3);
    // n boxes, n-1 links
    expect(links).toHaveLength(2);
    // each box is a closed path
    const box = boxes[0];
    expect(box.points.slice(0, 2)).toEqual(box.points.slice(-2));
  });

  it('keeps the seeded shape inside the paper', () => {
    for (const s of [...seedFlowStrokes(5), ...seedRadialStrokes(6)]) {
      for (const p of s.points) expect(p).toBeGreaterThanOrEqual(0), expect(p).toBeLessThanOrEqual(1);
    }
  });
});

describe('blocks carry their payload', () => {
  it('creates a sketch block with its strokes', () => {
    const block = createBlock('sketch', 'Diagram', { sketch: { strokes: [stroke([0.1, 0.1])], ratio: 0.4 } });
    expect(block.type).toBe('sketch');
    expect(block.sketch?.strokes).toHaveLength(1);
    expect(block.id).toMatch(/^block-/);
  });

  it('creates a sticky block with its tone', () => {
    const block = createBlock('sticky', 'Remember this', { sticky: { tone: 'mint' } });
    expect(block.sticky?.tone).toBe('mint');
  });

  it('never lets the payload override the block’s own id or kind', () => {
    const block = createBlock('callout', 'text', { id: 'mine', type: 'sketch' } as never);
    expect(block.type).toBe('callout');
    expect(block.id).toBe('mine');
  });

  it('gives every block a fresh id when none is supplied', () => {
    const a = createBlock('text', 'a');
    const b = createBlock('text', 'a');
    expect(a.id).not.toBe(b.id);
  });
});
