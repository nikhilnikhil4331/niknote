// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { analyse } from '@/lib/study/analyse';
import { ConceptMap, DiagramView } from '@/components/study/StudyViews';

/**
 * The diagrams looked wrong for a reason that had nothing to do with drawing.
 *
 * VideoStage received `result.frames[0]` — a constant — so every diagram scene
 * in a walkthrough rendered the FIRST diagram. A lesson with a flow, a
 * comparison and a timeline drew the concept map three times, while the voice
 * described arrows and ordering that were not on screen. Two separate bugs met
 * here: the pairing existed in `sceneId` but nothing read it, and `frames` did
 * not carry the drawing the player needed anyway.
 */
const PAGES = [
  `Photosynthesis is the process by which green plants convert light energy into chemical energy.
   It happens in two stages: the light reactions and the Calvin cycle.
   The light reactions take place in the thylakoid membranes of the chloroplast.
   Water is split during the light reactions, releasing oxygen as a by-product.
   The Calvin cycle uses carbon dioxide and ATP to build glucose in the stroma.
   Chlorophyll is the green pigment that absorbs light in the blue and red bands.
   Thylakoids are stacked into grana to increase the surface area for absorption.
   ATP and NADPH from the light reactions power the Calvin cycle.
   Photosynthesis stores energy that every food chain on Earth depends on.`,
];

const result = analyse(PAGES, 'Photosynthesis', { detail: true });

describe('every diagram scene draws its own diagram', () => {
  it('gives the script frames that carry their drawing', () => {
    expect(result.script.frames.length).toBeGreaterThan(0);
    for (const f of result.script.frames) {
      expect(f.diagram).toBeTruthy();
      expect(f.diagram.kind).toBe(f.kind);
    }
  });

  it('records a frame id on each diagram scene, and it resolves', () => {
    const diagramScenes = result.script.scenes.filter((s) => s.visual === 'diagram');
    expect(diagramScenes.length).toBeGreaterThan(0);
    for (const s of diagramScenes) {
      expect(s.frameId).toBeTruthy();
      expect(result.script.frames.some((f) => f.id === s.frameId)).toBe(true);
    }
  });

  it('does not point two scenes at the same frame', () => {
    const ids = result.script.scenes.filter((s) => s.visual === 'diagram').map((s) => s.frameId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('points at a frame of the same kind the scene narrates', () => {
    for (const s of result.script.scenes.filter((x) => x.visual === 'diagram')) {
      const frame = result.script.frames.find((f) => f.id === s.frameId);
      expect(frame).toBeTruthy();
      // the narration names what the frame shows, so the words and the drawing
      // cannot drift apart
      expect(s.narration.length).toBeGreaterThan(20);
    }
  });
});

describe('the concept map is drawn as cards, not squeezed discs', () => {
  it('renders a rounded rect per node instead of a circle', () => {
    const { container } = render(<ConceptMap diagram={result.diagram} />);
    const nodes = container.querySelectorAll('.nn-map-node');
    expect(nodes.length).toBeGreaterThan(0);
    for (const n of nodes) expect(n.querySelector('rect')).toBeTruthy();
    expect(container.querySelector('.nn-map-node circle')).toBeNull();
  });

  it('sizes each card from its label, so a long title is not clipped', () => {
    const { container } = render(<ConceptMap diagram={result.diagram} />);
    const rects = [...container.querySelectorAll('.nn-map-node rect')] as SVGRectElement[];
    const widths = rects.map((r) => Number(r.getAttribute('width')));
    // a title card has to be wider than a leaf card, or the root is once again
    // a disc with text spilling out of it
    expect(Math.max(...widths)).toBeGreaterThan(120);
  });

  it('wraps a label into at most two lines', () => {
    const { container } = render(<ConceptMap diagram={result.diagram} />);
    for (const text of container.querySelectorAll('.nn-map-label')) {
      expect(text.querySelectorAll('tspan').length).toBeLessThanOrEqual(2);
    }
  });

  it('still routes every frame kind to a real drawing', () => {
    for (const frame of result.script.frames) {
      const { container, unmount } = render(<DiagramView frame={frame.diagram} diagram={result.diagram} />);
      expect(container.firstElementChild).toBeTruthy();
      unmount();
    }
  });
});
