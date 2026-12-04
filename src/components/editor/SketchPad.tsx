// ============================================================
// Sketch — a freehand pad that lives inside a note.
//
// Why strokes and not a bitmap. A drawing saved as a PNG cannot be edited: you
// cannot undo one line, re-colour it, scale it, or turn it into a tiny payload
// that syncs. Every serious note app stores ink as geometry — Apple's PencilKit
// stores cubic splines, Samsung stores stroke paths — and this is the same
// decision at a smaller scale: an array of polylines in normalised coordinates.
//
// Normalised (0..1) coordinates mean the same drawing renders at 320px in a
// phone note and 900px in a desktop page, with no re-encoding.
//
// Pointer Events only. Mouse, pen and touch all arrive as pointer events, so
// there is one code path, and `pressure` is available where the device has it.
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Redo2, Trash2, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SketchData, SketchStroke } from '@/types/block';

export interface SketchPadProps {
  value?: SketchData;
  onChange?: (next: SketchData) => void;
  /** Read-only when the note is being previewed or printed. */
  readOnly?: boolean;
  className?: string;
}

const INKS = ['#171313', '#3285ED', '#C8392B', '#2F7D5B', '#8A5CF6'] as const;

/** Pen widths in sketch units. 0.004 at 640px wide is about 2.5px. */
const WIDTHS = [
  { id: 'fine', label: 'Fine', width: 0.004 },
  { id: 'medium', label: 'Medium', width: 0.008 },
  { id: 'bold', label: 'Bold', width: 0.016 },
] as const;

const EMPTY: SketchData = { strokes: [], ratio: 0.5 };

export const SketchPad: React.FC<SketchPadProps> = ({ value, onChange, readOnly = false, className }) => {
  const [data, setData] = useState<SketchData>(value ?? EMPTY);
  const [ink, setInk] = useState<string>(INKS[0]);
  const [width, setWidth] = useState<number>(WIDTHS[1].width);
  const [erasing, setErasing] = useState(false);
  const [drawing, setDrawing] = useState<SketchStroke | null>(null);
  const [redoStack, setRedoStack] = useState<SketchStroke[]>([]);
  const boardRef = useRef<HTMLDivElement | null>(null);

  // The parent owns the value. Re-sync when it changes elsewhere (undo in the
  // block editor, a synced page), but never while a stroke is in progress.
  useEffect(() => {
    if (drawing) return;
    if (value && JSON.stringify(value) !== JSON.stringify(data)) setData(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = useCallback(
    (next: SketchData) => {
      setData(next);
      onChange?.(next);
    },
    [onChange],
  );

  /** Pointer position → normalised coordinates inside the board. */
  const pointOf = (event: React.PointerEvent): [number, number] | null => {
    const board = boardRef.current;
    if (!board) return null;
    const rect = board.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    // Clamp: a stroke that leaves the board and comes back should not come back
    // with points far outside the box.
    return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  };

  const start = (event: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const at = pointOf(event);
    if (!at) return;
    (event.target as Element).setPointerCapture?.(event.pointerId);

    if (erasing) {
      // Erase by proximity: the nearest stroke goes, and only that one.
      const hit = nearestStroke(data.strokes, at);
      if (hit !== null) {
        commit({ ...data, strokes: data.strokes.filter((_, i) => i !== hit) });
        setRedoStack([]);
      }
      return;
    }

    setDrawing({ color: ink, width, points: [...at], kind: 'pen' });
    setRedoStack([]);
  };

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || !drawing) return;
    const at = pointOf(event);
    if (!at) return;
    // Skip points closer than half a pixel: a 60Hz pointer on a slow stroke
    // otherwise writes hundreds of identical points into the payload.
    const last = drawing.points.slice(-2);
    if (last.length === 2) {
      const dx = at[0] - last[0];
      const dy = at[1] - last[1];
      if (dx * dx + dy * dy < 1e-6) return;
    }
    // Mutate a copy: a new array per pointermove on a long stroke is thousands
    // of allocations a second, and React only needs the finished stroke.
    const next = { ...drawing, points: [...drawing.points, ...at] };
    setDrawing(next);
  };

  const finish = () => {
    if (!drawing) return;
    // A single tap is a dot, not a stroke: keep it, but normalise its two points
    // so renderers that compute a length do not divide by zero.
    const points = drawing.points.length < 4 ? [...drawing.points, ...drawing.points.slice(-2)] : drawing.points;
    commit({ ...data, strokes: [...data.strokes, { ...drawing, points }] });
    setDrawing(null);
  };

  const undo = () => {
    if (!data.strokes.length) return;
    const last = data.strokes[data.strokes.length - 1];
    setRedoStack((r) => [...r, last]);
    commit({ ...data, strokes: data.strokes.slice(0, -1) });
  };

  const redo = () => {
    if (!redoStack.length) return;
    const stroke = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    commit({ ...data, strokes: [...data.strokes, stroke] });
  };

  const clear = () => {
    if (!data.strokes.length) return;
    setRedoStack([]);
    commit({ ...data, strokes: [] });
  };

  const shown = useMemo(() => (drawing ? [...data.strokes, drawing] : data.strokes), [data.strokes, drawing]);
  const ratio = data.ratio ?? 0.5;

  return (
    <div className={cn('nn-sketch', className)}>
      {!readOnly && (
        <div className="nn-sketch-bar" role="toolbar" aria-label="Drawing tools">
          <div className="nn-sketch-inks" role="radiogroup" aria-label="Ink colour">
            {INKS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={ink === c && !erasing}
                aria-label={`Ink ${c}`}
                className={cn('nn-sketch-ink', ink === c && !erasing && 'is-on')}
                style={{ background: c }}
                onClick={() => { setInk(c); setErasing(false); }}
              />
            ))}
          </div>

          <div className="nn-sketch-widths" role="radiogroup" aria-label="Pen width">
            {WIDTHS.map((w) => (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={width === w.width && !erasing}
                aria-label={w.label}
                className={cn('nn-sketch-width', width === w.width && !erasing && 'is-on')}
                onClick={() => { setWidth(w.width); setErasing(false); }}
              >
                <i style={{ width: w.width * 260 + 2, height: w.width * 260 + 2 }} />
              </button>
            ))}
          </div>

          <div className="nn-sketch-tools">
            <button type="button" aria-pressed={erasing} aria-label="Eraser" className={cn(erasing && 'is-on')} onClick={() => setErasing((v) => !v)}>
              <Eraser size={14} />
            </button>
            <button type="button" aria-label="Undo stroke" onClick={undo} disabled={!data.strokes.length}>
              <Undo2 size={14} />
            </button>
            <button type="button" aria-label="Redo stroke" onClick={redo} disabled={!redoStack.length}>
              <Redo2 size={14} />
            </button>
            <button type="button" aria-label="Clear drawing" onClick={clear} disabled={!data.strokes.length}>
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      )}

      <div
        ref={boardRef}
        className={cn('nn-sketch-board', erasing && !readOnly && 'is-erasing')}
        style={{ paddingBottom: `${ratio * 100}%` }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerLeave={finish}
        onPointerCancel={finish}
        role={readOnly ? 'img' : 'application'}
        aria-label={readOnly ? 'A drawing' : 'Drawing canvas'}
        tabIndex={readOnly ? -1 : 0}
      >
        <svg
          className="nn-sketch-ink-layer"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {shown.map((stroke, i) => (
            <polyline
              key={i}
              points={toSvgPoints(stroke.points)}
              fill="none"
              stroke={stroke.color}
              // Width is in units of the 1000-box's shorter side; vector-effect
              // keeps it constant while preserveAspectRatio stretches the box.
              strokeWidth={stroke.width * 1000}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              opacity={stroke.kind === 'highlighter' ? 0.4 : 1}
            />
          ))}
        </svg>
        {!readOnly && !shown.length && <span className="nn-sketch-hint">Draw here — finger, pen or mouse</span>}
      </div>
    </div>
  );
};

/** Normalised pairs → an SVG points string in the 1000-box. */
export function toSvgPoints(points: number[]): string {
  let out = '';
  for (let i = 0; i + 1 < points.length; i += 2) {
    out += `${(points[i] * 1000).toFixed(1)},${(points[i + 1] * 1000).toFixed(1)} `;
  }
  return out.trim();
}

/**
 * Index of the stroke nearest to a point, within a thumb-sized radius.
 *
 * Erasing the whole stroke under the finger — rather than rubbing out pixels —
 * is what makes undo a stroke-level operation and keeps the payload a list.
 */
export function nearestStroke(strokes: SketchStroke[], at: [number, number], radius = 0.035): number | null {
  let best: number | null = null;
  let bestDistance = radius * radius;
  strokes.forEach((stroke, index) => {
    for (let i = 0; i + 1 < stroke.points.length; i += 2) {
      const dx = stroke.points[i] - at[0];
      const dy = stroke.points[i + 1] - at[1];
      const d = dx * dx + dy * dy;
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    }
  });
  return best;
}

export default SketchPad;
