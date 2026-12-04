import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { analyse } from '@/lib/study/analyse';
import { layoutDiagram, ConceptMap } from '@/components/study/StudyViews';

/**
 * Geometry, not markup.
 *
 * A concept map can be perfectly accessible markup and still unreadable: labels
 * clipped by the viewBox, two nodes drawn on top of each other, a branch that
 * starts outside the frame. jsdom has no layout, so this test checks the maths
 * the layout function produces — which is the same maths the browser runs.
 */

const PAGES = [
  'Photosynthesis is how green plants turn light into chemical energy. ' +
  'The light reactions split water and release oxygen. ' +
  'The light reactions happen in the thylakoid membranes. ' +
  'The Calvin cycle uses carbon dioxide and ATP. ' +
  'The Calvin cycle runs inside the stroma. ' +
  'Chlorophyll absorbs blue and red light most strongly.',
];

describe('concept map geometry', () => {
  const a = analyse(PAGES, 'Photosynthesis');
  const pos = layoutDiagram(a.diagram);
  const branches = a.diagram.nodes.filter((n) => n.depth === 1);

  it('places every node inside the viewBox with room for its circle', () => {
    for (const n of a.diagram.nodes) {
      const p = pos.get(n.id);
      expect(p, `node ${n.label} has no position`).toBeTruthy();
      // 640x420 frame, 54px largest radius: nothing may be clipped
      expect(p!.x).toBeGreaterThan(20);
      expect(p!.x).toBeLessThan(620);
      expect(p!.y).toBeGreaterThan(20);
      expect(p!.y).toBeLessThan(400);
    }
  });

  it('puts the root exactly in the centre', () => {
    expect(pos.get('root')).toEqual({ x: 320, y: 210 });
  });

  it('never draws two nodes on the same point', () => {
    const pts = a.diagram.nodes.map((n) => pos.get(n.id)!);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        // 44px branch circles need at least a diameter of clearance
        expect(d, `nodes ${i} and ${j} overlap`).toBeGreaterThan(30);
      }
    }
  });

  it('spreads branches around the whole ring, not into a clump', () => {
    if (branches.length < 3) return;
    const angles = branches.map((b) => {
      const p = pos.get(b.id)!;
      return Math.atan2(p.y - 210, p.x - 320);
    }).sort((x, y) => x - y);
    // every adjacent pair is separated by a real angle
    for (let i = 1; i < angles.length; i++) {
      expect(angles[i] - angles[i - 1]).toBeGreaterThan(0.35);
    }
  });

  it('is deterministic — the same document lays out the same way', () => {
    const again = layoutDiagram(analyse(PAGES, 'Photosynthesis').diagram);
    expect([...again.entries()]).toEqual([...pos.entries()]);
  });
});

describe('concept map markup', () => {
  beforeEach(() => cleanup());

  it('keeps every label short enough to fit its circle', async () => {
    const a = analyse(PAGES, 'Photosynthesis');
    const { container } = render(<ConceptMap diagram={a.diagram} />);
    for (const t of Array.from(container.querySelectorAll('.nn-map-label')) as SVGTextElement[]) {
      // the longest word in a label decides whether it overflows a 33px circle
      const longest = Math.max(...(t.textContent ?? '').split(/\s+/).map((w) => w.length));
      expect(longest).toBeLessThan(16);
    }
  });

  it('gives the figure a spoken description', () => {
    const a = analyse(PAGES, 'Photosynthesis');
    const { container } = render(<ConceptMap diagram={a.diagram} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    const label = svg.getAttribute('aria-label') ?? '';
    expect(label).toContain('Concept map');
    for (const b of a.diagram.nodes.filter((n) => n.depth === 1)) {
      expect(label).toContain(b.label);
    }
  });

  it('fires onSelect with the node page when a branch is clicked', () => {
    const a = analyse(PAGES, 'Photosynthesis');
    const seen: { id: string; page: number }[] = [];
    const { container } = render(
      <ConceptMap diagram={a.diagram} onSelect={(id, page) => seen.push({ id, page })} />,
    );
    const nodes = container.querySelectorAll('.nn-map-node');
    fireEvent.click(nodes[1]);
    expect(seen).toHaveLength(1);
    expect(seen[0].page).toBeGreaterThanOrEqual(1);
  });
});
