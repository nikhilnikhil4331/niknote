// ============================================================
// Study Studio — the visual layer.
//
// Three pieces, drawn in the app's own language rather than a widget library:
//
//   ConceptMap   the diagram, laid out radially from the document's own thesis
//   VideoStage   a frame that renders one scene of the script
//
// All shapes come from the brand: ink hairlines, ivory paper, one blue, one
// coral, one yellow. The map is deterministic — same document, same layout —
// so a reader can come back to it and find the same branch in the same place.
// ============================================================

import React, { useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { Diagram, Scene, VideoScript } from '@/lib/study/analyse';
import type { DiagramFrame } from '@/lib/study/diagrams';
import { clock } from '@/lib/study/narrate';

// ------------------------------------------------------------- concept map --

export interface ConceptMapProps {
  diagram: Diagram;
  /** Highlight a branch (used while its scene is playing). */
  activeId?: string | null;
  className?: string;
  /** Called when a node is clicked, so the page can jump to its page. */
  onSelect?: (nodeId: string, page: number) => void;
}

const VIEW = { w: 640, h: 420 };

/**
 * Radial layout with a fixed seed: branch i sits at angle i/n * 2π, leaves sit
 * outward from their branch at a smaller radius, fanned around it.
 *
 * No force simulation and no randomness. A diagram that rearranges itself
 * between visits is a diagram you cannot learn.
 */
export function layoutDiagram(diagram: Diagram) {
  const cx = VIEW.w / 2;
  const cy = VIEW.h / 2;
  const positions = new Map<string, { x: number; y: number }>();
  positions.set('root', { x: cx, y: cy });

  const branches = diagram.nodes.filter((n) => n.depth === 1);
  const leaves = diagram.nodes.filter((n) => n.depth === 2);
  const ringR = Math.min(VIEW.w, VIEW.h) * 0.31;

  branches.forEach((b, i) => {
    // Start at -90° so the first branch sits at the top, which is where a
    // reader's eye lands.
    const a = -Math.PI / 2 + (i / Math.max(1, branches.length)) * Math.PI * 2;
    positions.set(b.id, { x: cx + Math.cos(a) * ringR, y: cy + Math.sin(a) * ringR });

    const mine = leaves.filter((l) => diagram.edges.some((e) => e.from === b.id && e.to === l.id));
    mine.forEach((leaf, k) => {
      const spread = 0.34;
      const la = a + (mine.length === 1 ? 0 : (k / (mine.length - 1) - 0.5) * spread);
      const r = ringR * 0.52;
      positions.set(leaf.id, { x: cx + Math.cos(la) * (ringR + r), y: cy + Math.sin(la) * (ringR + r) });
    });
  });

  return positions;
}

export const ConceptMap: React.FC<ConceptMapProps> = ({ diagram, activeId, className, onSelect }) => {
  const pos = useMemo(() => layoutDiagram(diagram), [diagram]);
  const byId = useMemo(() => new Map(diagram.nodes.map((n) => [n.id, n])), [diagram]);

  const wrap = (text: string, max = 18) => {
    const words = text.split(' ');
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > max) { lines.push(line.trim()); line = w; }
      else line = (line + ' ' + w).trim();
    }
    if (line) lines.push(line);
    return lines.slice(0, 3);
  };

  return (
    <svg
      className={cn('nn-map', className)}
      viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
      role="img"
      aria-label={`Concept map: ${diagram.nodes.filter((n) => n.depth === 1).map((n) => n.label).join(', ')}`}
    >
      {/* Edges first, so nodes always sit on top. */}
      <g className="nn-map-edges">
        {diagram.edges.map((e, i) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          const active = activeId === e.from || activeId === e.to;
          // A slight curve reads as a branch; a straight line reads as a wire.
          const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.08;
          const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.08;
          return (
            <path
              key={`${e.from}-${e.to}-${i}`}
              d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
              className={cn('nn-map-edge', active && 'is-active')}
            />
          );
        })}
      </g>

      <g className="nn-map-nodes">
        {diagram.nodes.map((n) => {
          const p = pos.get(n.id);
          if (!p) return null;
          const lines = wrap(n.label);
          const isRoot = n.depth === 0;
          const r = isRoot ? 54 : n.depth === 1 ? 44 : 33;
          return (
            <g
              key={n.id}
              className={cn('nn-map-node', `is-depth-${n.depth}`, activeId === n.id && 'is-active')}
              transform={`translate(${p.x} ${p.y})`}
              onClick={onSelect ? () => onSelect(n.id, n.page) : undefined}
              style={onSelect ? { cursor: 'pointer' } : undefined}
            >
              <circle r={r} />
              {lines.map((line, i) => (
                <text
                  key={i}
                  y={-((lines.length - 1) * 11) / 2 + i * 11}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={cn('nn-map-label', isRoot && 'is-root')}
                >
                  {line}
                </text>
              ))}
            </g>
          );
        })}
      </g>

      {/* Page numbers help a reader get back to the source; they stay quiet. */}
      <g className="nn-map-pages">
        {diagram.nodes.filter((n) => n.depth === 1).map((n) => {
          const p = pos.get(n.id);
          if (!p) return null;
          return (
            <text key={`p-${n.id}`} x={p.x} y={p.y + 33} textAnchor="middle" className="nn-map-page">
              p{n.page}
            </text>
          );
        })}
      </g>
      <title>{diagram.title}</title>
    </svg>
  );
};

// --------------------------------------------------------------- video stage --

// --------------------------------------------------------- other diagrams --

/**
 * The process strip.
 *
 * Steps read left to right and wrap, because a vertical list of five boxes on a
 * 16:9 frame is a list, not a diagram. The arrow between two steps is drawn as
 * a chevron in the brand ink rather than an SVG marker, so it stays crisp at
 * every density and needs no defs block.
 */
export const FlowDiagram: React.FC<{ frame: DiagramFrame; activeIndex?: number; className?: string }> = ({ frame, activeIndex, className }) => {
  const steps = frame.meta.steps ?? [];
  return (
    <ol className={cn('nn-flow', className)} aria-label={frame.question}>
      {steps.map((step, i) => (
        <li key={`${step.label}-${i}`} className={cn('nn-flow-step', activeIndex === i && 'is-active')}>
          <span className="nn-flow-num" aria-hidden>{i + 1}</span>
          <span className="nn-flow-text">{step.label}</span>
          <span className="nn-flow-page">p{step.page}</span>
        </li>
      ))}
    </ol>
  );
};

/**
 * The two-column comparison.
 *
 * Each column is a heading and its own items, laid out as a real table so the
 * eye can run across a row and see the difference rather than read two lists.
 */
export const CompareDiagram: React.FC<{ frame: DiagramFrame; className?: string }> = ({ frame, className }) => {
  const columns = frame.meta.columns ?? [];
  if (columns.length < 2) return null;
  const rows = Math.max(columns[0].items.length, columns[1].items.length);
  return (
    <div className={cn('nn-compare', className)} role="table" aria-label={frame.question}>
      <div className="nn-compare-head" role="row">
        {columns.map((c) => (
          <div key={c.heading} role="columnheader" className="nn-compare-heading">{c.heading}</div>
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div className="nn-compare-row" role="row" key={r}>
          {columns.map((c) => (
            <div key={c.heading} role="cell" className="nn-compare-cell">{c.items[r] ?? ''}</div>
          ))}
        </div>
      ))}
    </div>
  );
};

/**
 * The timeline.
 *
 * A single spine with the events hung off it, alternating sides on a wide
 * frame. Alternating keeps the labels from stacking on top of each other when
 * the events are long sentences, which they usually are.
 */
export const TimelineDiagram: React.FC<{ frame: DiagramFrame; className?: string }> = ({ frame, className }) => {
  const events = frame.meta.events ?? [];
  return (
    <ol className={cn('nn-timeline', className)} aria-label={frame.question}>
      {events.map((event, i) => (
        <li key={`${event.when}-${i}`} className={cn('nn-timeline-event', i % 2 ? 'is-right' : 'is-left')}>
          <span className="nn-timeline-when">{event.when}</span>
          <span className="nn-timeline-label">{event.label}</span>
          <span className="nn-timeline-dot" aria-hidden />
        </li>
      ))}
    </ol>
  );
};

/**
 * The outline.
 *
 * Indentation is the whole diagram, so it is set as text with a scaled left
 * margin and a hairline per level rather than as boxes: an outline the reader
 * cannot scan down is not an outline.
 */
export const OutlineDiagram: React.FC<{ frame: DiagramFrame; className?: string }> = ({ frame, className }) => {
  const rows = frame.meta.outline ?? [];
  return (
    <ul className={cn('nn-outline', className)} aria-label={frame.question}>
      {rows.map((row, i) => (
        <li key={`${row.label}-${i}`} className={cn('nn-outline-row', `is-level-${row.level}`)} style={{ paddingLeft: (row.level - 1) * 22 }}>
          <span className="nn-outline-mark" aria-hidden>{row.level === 1 ? '§' : '·'}</span>
          <span className="nn-outline-text">{row.label}</span>
          <span className="nn-outline-page">p{row.page}</span>
        </li>
      ))}
    </ul>
  );
};

/** The renderer for whichever kind a frame is. One switch, so a new kind cannot
 *  reach the stage without a drawing of its own. */
export const DiagramView: React.FC<{ frame: DiagramFrame; diagram: Diagram; className?: string }> = ({ frame, diagram, className }) => {
  switch (frame.kind) {
    case 'concept': return <ConceptMap diagram={diagram} className={className} />;
    case 'flow': return <FlowDiagram frame={frame} className={className} />;
    case 'compare': return <CompareDiagram frame={frame} className={className} />;
    case 'timeline': return <TimelineDiagram frame={frame} className={className} />;
    case 'hierarchy': return <OutlineDiagram frame={frame} className={className} />;
  }
};

export interface VideoStageProps {
  scene: Scene;
  script: VideoScript;
  /** Seconds into the whole video. */
  time: number;
  playing: boolean;
  className?: string;
  diagram?: Diagram;
  /** The diagram this scene explains, when the scene is a diagram scene. */
  frame?: DiagramFrame;
}

/**
 * One frame of the video.
 *
 * The frame is a 16:9 card that shows exactly what the narration is saying:
 * a title card, the points as bullets, the map, the terms, or the recap. Text
 * appears at the pace of the scene rather than all at once, so a paused frame
 * is still readable.
 */
export const VideoStage: React.FC<VideoStageProps> = ({ scene, script, time, playing, className, diagram, frame }) => {
  const local = Math.max(0, time - scene.start);
  const progress = Math.min(1, local / Math.max(1, scene.duration));
  // How many bullets should be visible by now — one every 1.6s after a beat.
  const visibleBullets = Math.min(
    scene.bullets.length,
    Math.max(0, Math.floor((local - 1.2) / 1.6) + 1),
  );

  return (
    <div className={cn('nn-stage', `is-${scene.visual}`, !playing && 'is-paused', className)}>
      <div className="nn-stage-chrome">
        <span className="nn-stage-kicker">{playing ? 'Now playing' : 'Paused'}</span>
        <span className="nn-stage-clock">{clock(scene.start + local)} / {clock(script.durationSeconds)}</span>
      </div>

      {scene.visual === 'title' && (
        <div className="nn-stage-body nn-stage-title">
          <h3>{scene.title}</h3>
          <p>{scene.narration}</p>
        </div>
      )}

      {scene.visual !== 'title' && scene.visual !== 'diagram' && (
        <div className="nn-stage-body">
          <h3 className="nn-stage-heading">{scene.title}</h3>
          <ul className="nn-stage-points">
            {scene.bullets.slice(0, visibleBullets).map((b, i) => (
              <li key={i} className="nn-stage-point">
                <span className="nn-stage-bullet" aria-hidden />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {scene.visual === 'diagram' && diagram && (
        <div className="nn-stage-body nn-stage-map">
          {/* The frame decides the drawing. The concept map used to be the only
              option, so every diagram scene — including the ones about a
              process or a timeline — showed a map of something else. */}
          {frame ? <DiagramView frame={frame} diagram={diagram} /> : <ConceptMap diagram={diagram} />}
        </div>
      )}

      <div className="nn-stage-progress" aria-hidden>
        <i style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
};

export default VideoStage;
