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
import { easeOut, shotAt } from '@/lib/study/direction';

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

  /*
     Label wrapping, sized to the box the label actually gets.

     The old map put every node inside a circle — 54 px for the title, 44 for a
     branch — and wrapped at 18 characters. A document title is longer than
     that, so the root was three cramped lines inside a small disc and the
     branches were clipped at the edge of their circle. That is what made the
     diagram look badly drawn: not the geometry, the text.
     
     Cards have width, so wrapping can be generous and the shape can be sized
     from the text instead of the other way round.
  */
  const wrap = (text: string, max: number) => {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > max) { lines.push(line.trim()); line = w; }
      else line = (line + ' ' + w).trim();
    }
    if (line) lines.push(line);
    // Two lines on a leaf keeps the map from turning into a wall of text; a
    // longer label is the summary's job, not the diagram's.
    return lines.slice(0, 2);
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
          const isRoot = n.depth === 0;
          // A card is sized by its content: the root gets the most room because
          // it carries the document's own title, a branch a little less, a leaf
          // the least. Widths are in viewBox units, so they scale with the
          // frame instead of needing a media query per breakpoint.
          const maxChars = isRoot ? 22 : n.depth === 1 ? 16 : 13;
          const lines = wrap(n.label, maxChars);
          const padX = isRoot ? 20 : 14;
          const padY = isRoot ? 15 : 11;
          const fontSize = isRoot ? 15 : n.depth === 1 ? 12 : 10.5;
          const lineH = fontSize * 1.32;
          const w = Math.min(
            isRoot ? 250 : n.depth === 1 ? 190 : 150,
            Math.max(isRoot ? 130 : 96, Math.max(...lines.map((l) => l.length)) * fontSize * 0.56 + padX * 2),
          );
          const h = lines.length * lineH + padY * 2;
          return (
            <g
              key={n.id}
              className={cn('nn-map-node', `is-depth-${n.depth}`, activeId === n.id && 'is-active')}
              transform={`translate(${p.x} ${p.y})`}
              onClick={onSelect ? () => onSelect(n.id, n.page) : undefined}
              style={onSelect ? { cursor: 'pointer' } : undefined}
            >
              {/* An inverted radius reads as a note pinned to a wall, which is
                  the brand's own shape language, rather than a bubble chart. */}
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                rx={isRoot ? 12 : 9}
                ry={isRoot ? 12 : 9}
              />
              <text
                textAnchor="middle"
                dominantBaseline="middle"
                className={cn('nn-map-label', isRoot && 'is-root')}
                style={{ fontSize, fontWeight: isRoot ? 700 : 600 }}
              >
                {lines.map((line, i) => (
                  <tspan
                    key={i}
                    x={0}
                    y={(i - (lines.length - 1) / 2) * lineH}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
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
            <text key={`p-${n.id}`} x={p.x} y={p.y + 46} textAnchor="middle" className="nn-map-page">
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
 * The bar chart.
 *
 * The other frames arrange words; this one has to arrange a magnitude, and the
 * only honest way to draw a magnitude is a length proportional to it. Three
 * choices follow from that:
 *
 *   - bar length is `value / max`, not a log or a rank, so twice the number is
 *     visibly twice as long;
 *   - the value is printed at the end of every bar, because a bar you have to
 *     measure against an axis is a bar you cannot read on a phone;
 *   - the baseline is a real zero. A chart that starts at the smallest value
 *     exaggerates differences, which is how a 3% gap ends up looking decisive.
 */
export const BarChart: React.FC<{ frame: DiagramFrame; className?: string }> = ({ frame, className }) => {
  const series = frame.meta.series ?? [];
  if (!series.length) return null;
  const max = Math.max(...series.map((d) => d.value)) || 1;
  const format = (v: number, unit: string) => {
    const rounded = v >= 100 ? Math.round(v).toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 1 });
    return unit === '%' ? `${rounded}%` : unit === 'money' ? `₹${rounded}` : `${rounded} ${unit}`;
  };
  return (
    <figure className={cn('nn-chart', className)} aria-label={frame.question}>
      <div className="nn-chart-plot">
        {series.map((d, i) => {
          const pct = Math.max(2, (d.value / max) * 100);
          return (
            <div className="nn-chart-row" key={`${d.label}-${i}`}>
              <span className="nn-chart-label" title={d.label}>{d.label}</span>
              <span className="nn-chart-track">
                {/* width as a percentage of the largest value = an axis at zero */}
                <span className="nn-chart-bar" style={{ width: `${pct}%` }} />
                <span className="nn-chart-value">{format(d.value, d.unit)}</span>
              </span>
            </div>
          );
        })}
      </div>
      <figcaption className="nn-chart-foot">Values as stated in the document · p{series[0].page}</figcaption>
    </figure>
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
    case 'chart': return <BarChart frame={frame} className={className} />;
  }
};

/**
 * The points rail.
 *
 * A body scene used to be a heading and a `<ul>`: the same shape for a thesis
 * and a five-step mechanism, and visually identical to a captioned slide. The
 * user's verdict on that was blunt and correct — it plays like text-to-speech,
 * because the picture never says anything the voice is not already saying.
 *
 * This rail gives the frame a structure of its own: bullets become nodes on a
 * spine, the spine grows as the points arrive, and the number in a point is
 * lifted out and set large, because a number is what the eye should catch
 * first. It is still honest — every node is a sentence from the document.
 */
export const PointsRail: React.FC<{
  points: string[];
  beats: number[];
  local: number;
  ease: (t: number) => number;
  reveal: number | undefined;
  wordIndexes?: number[];
}> = ({ points, beats, local, ease, reveal, wordIndexes = [] }) => {
  if (!points.length) return null;
  return (
    <ol className="nn-rail" aria-label="Key points">
      {points.map((point, i) => {
        const at = beats[Math.min(i, beats.length - 1)] ?? 0;
        const arrive = ease((local - at) / 0.42);
        // A leading quantity is the point's own visual: "42% of students" is
        // remembered as 42, so the 42 is drawn at display size and the rest of
        // the sentence runs beneath it.
        const lead = /^\s*(₹?\d[\d.,]*\s*(?:%|percent|lakh|crore|million|billion|thousand|kg|km)?)/i.exec(point);
        const figure = lead ? lead[1].trim() : null;
        const rest = figure ? point.slice(lead![0].length).trim() : point;
        return (
          <li
            key={i}
            className={cn('nn-rail-node', arrive > 0.35 && 'is-in', figure && 'has-figure')}
            style={{ opacity: arrive, transform: `translateY(${(1 - arrive) * 16}px)` }}
          >
            <span className="nn-rail-spine" aria-hidden>
              <span className="nn-rail-dot" />
            </span>
            <span className="nn-rail-body">
              {figure && <strong className="nn-rail-figure">{figure}</strong>}
              <span className="nn-rail-text">
                {(figure ? rest : point).split(/\s+/).filter(Boolean).map((w, k) => (
                  <span key={k} className={cn('nn-word', k <= (wordIndexes[i] ?? -1) && 'is-spoken')}>{w}{' '}</span>
                ))}
              </span>
            </span>
          </li>
        );
      })}
      {/* the spine's open end: it reads as a list that is still going, which is
          what a chapter is */}
      <li className="nn-rail-tail" aria-hidden style={{ opacity: reveal ?? 0 }} />
    </ol>
  );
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
 * This used to be a slide: a heading, then bullets appended 1.6 seconds
 * apart, then nothing. The user's complaint was exact — "you are only doing
 * summary text-to-speech" — because a 40-second scene was 40 seconds of one
 * unchanging card.
 *
 * Now every frame is computed by `shotAt`, which returns a camera transform,
 * the live beats and the word being spoken. The stage draws those numbers and
 * nothing else, so the picture is always in step with the narration, always
 * seekable, and — the part that was missing — never still.
 */
export const VideoStage: React.FC<VideoStageProps> = ({ scene, script, time, playing, className, diagram, frame }) => {
  const shot = useMemo(() => shotAt(scene, time), [scene, time]);

  // The visible bullets are the ones whose beat has started. Tying them to the
  // sentences rather than to a fixed 1.6s tick is what makes the text land on
  // the word that introduces it instead of drifting behind the voice.
  const visibleBullets = scene.bullets.length
    ? Math.min(
        scene.bullets.length,
        Math.max(1, Math.ceil(shot.progress <= 0 ? 1 : shot.beats.length * shot.progress)),
      )
    : 0;

  const cameraTransform = `scale(${shot.cameraStyle.scale}) translate3d(${shot.cameraStyle.x}%, ${shot.cameraStyle.y}%, 0)`;

  return (
    <div
      className={cn('nn-stage', `is-${scene.visual}`, `cam-${shot.camera}`, !playing && 'is-paused', className)}
      data-settling={shot.settling ? 'true' : 'false'}
    >
      <div className="nn-stage-chrome">
        <span className="nn-stage-kicker">{playing ? 'Now playing' : 'Paused'}</span>
        <span className="nn-stage-clock">{clock(scene.start + shot.local)} / {clock(script.durationSeconds)}</span>
      </div>

      {/* Everything that moves lives inside the camera, so a single transform
          drives the whole frame and the picture cannot drift apart from itself. */}
      <div
        className="nn-stage-camera"
        style={{ transform: cameraTransform, opacity: shot.reveal.decoration }}
      >
        <div className="nn-stage-grid" aria-hidden />

        {scene.visual === 'title' && (
          <div className="nn-stage-body nn-stage-title">
            <h3 style={{ opacity: shot.reveal.heading, transform: `translateY(${(1 - shot.reveal.heading) * 14}px)` }}>
              {scene.title}
            </h3>
            <p style={{ opacity: shot.reveal.body }}>
              {shot.current
                ? shot.current.words.map((w, i) => (
                    <span key={i} className={cn('nn-word', i <= shot.wordIndex && 'is-spoken')}>
                      {w}{' '}
                    </span>
                  ))
                : scene.narration}
            </p>
          </div>
        )}

        {scene.visual !== 'title' && scene.visual !== 'diagram' && (
          <div className="nn-stage-body">
            <h3
              className="nn-stage-heading"
              style={{ opacity: shot.reveal.heading, transform: `translateY(${(1 - shot.reveal.heading) * 12}px)` }}
            >
              {scene.title}
            </h3>
            {/*
              Every body scene is built from the same rail. It used to be a
              <ul> of bullets that appeared one by one — structurally a caption,
              which is why these scenes read as narration with subtitles. The
              rail gives the frame its own geometry, lifts any number into
              display type, and keeps the per-word highlight, so the picture
              tracks the voice instead of merely accompanying it.
            */}
            <PointsRail
              points={scene.bullets.slice(0, visibleBullets)}
              beats={shot.beats.map((b) => b.at)}
              local={shot.local}
              ease={easeOut}
              reveal={shot.reveal.body}
              wordIndexes={shot.bulletWord}
            />
          </div>
        )}

        {scene.visual === 'diagram' && diagram && (
          <div className="nn-stage-body nn-stage-map" style={{ opacity: shot.reveal.body }}>
            {/* The frame decides the drawing. The concept map used to be the only
                option, so every diagram scene — including the ones about a
                process or a timeline — showed a map of something else. */}
            {frame ? <DiagramView frame={frame} diagram={diagram} /> : <ConceptMap diagram={diagram} />}
          </div>
        )}
      </div>

      <div className="nn-stage-progress" aria-hidden>
        <i style={{ width: `${shot.progress * 100}%` }} />
      </div>
    </div>
  );
};

export default VideoStage;
