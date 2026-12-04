/**
 * Diagrams: more than a concept map.
 *
 * The Study Studio makes a video out of a PDF. The first version drew one
 * diagram — a map of the document's ideas — and said so out loud. A reader who
 * uploads a chapter about a process needs the order of the steps; a reader who
 * uploads a comparison needs the two columns. So there are now five kinds, and
 * the rule that matters most is the one that keeps a frame honest: a diagram is
 * only built when the text actually supports it.
 *
 * These tests therefore check two things in equal measure:
 *   · a document that HAS the structure gets the frame, with the right content
 *   · a document that does NOT gets nothing, rather than an invented one
 */
import { describe, expect, it } from 'vitest';
import { analyse } from '@/lib/study/analyse';
import {
  buildComparison,
  buildFlow,
  buildFrames,
  buildHierarchy,
  buildTimeline,
  dateSortKey,
  findDate,
  looksContrasting,
  looksSequential,
  splitContrast,
} from '@/lib/study/diagrams';

const PHOTOSYNTHESIS = [
  `Photosynthesis is the process by which green plants convert light energy into chemical energy.
   It happens in two stages that work together. Chlorophyll is the green pigment that absorbs light.
   First, the light reactions split water and release oxygen.
   Then the Calvin cycle uses carbon dioxide and the energy from the first stage.
   Finally, the plant stores the result as glucose.
   Light reactions happen in the thylakoid membrane, whereas the Calvin cycle happens in the stroma.
   The stroma is the fluid inside the chloroplast.
   Oxygen is released as a by-product of the whole process.`,
];

const TIMELINE_DOC = [
  `The company was founded in 1998 as a small studio.
   In March 2004 it released its first product to the public.
   The team opened a second office in 2011.
   By 2019 it had more than a thousand employees.
   In 2024 the founders stepped back from daily work.`,
];

const FLAT_NOTE = [
  `My favourite colour is blue. I like the sea. The sea is calm in the morning.
   Lists are useful. I write lists every day.`,
];

describe('detecting what a document can support', () => {
  it('recognises process language', () => {
    expect(looksSequential('First, the light reactions split water.')).toBe(true);
    expect(looksSequential('Then the Calvin cycle uses carbon dioxide.')).toBe(true);
    expect(looksSequential('My favourite colour is blue.')).toBe(false);
  });

  it('recognises contrast language', () => {
    expect(looksContrasting('Light reactions happen in the thylakoid, whereas the Calvin cycle happens in the stroma.')).toBe(true);
    expect(looksContrasting('Lists are useful.')).toBe(false);
  });

  it('finds dates in the shapes documents actually use', () => {
    expect(findDate('It was founded in 1998 as a studio.')).toBe('1998');
    expect(findDate('In March 2004 it released its first product.')).toBe('Mar 2004');
    expect(findDate('Published 2026-03-12 by the team')).toBe('2026-03-12');
    expect(findDate('Signed on 12 March 2026 at noon')).toBe('Mar 12, 2026');
  });

  it('does not mistake a number for a date', () => {
    // A rupee amount, a percentage and a plain count are not years.
    expect(findDate('It cost 1,250 rupees.')).toBeNull();
    expect(findDate('That is 45 percent of the total.')).toBeNull();
    expect(findDate('There were 120 students.')).toBeNull();
  });

  it('splits a contrast into two statements, keeping each side’s verb', () => {
    const pair = splitContrast('Light reactions happen in the thylakoid, whereas the Calvin cycle happens in the stroma.');
    expect(pair).not.toBeNull();
    expect(pair![0]).toContain('Light reactions happen');
    expect(pair![1]).toContain('Calvin cycle happens');
  });

  it('refuses to split a sentence that is not a contrast', () => {
    expect(splitContrast('The stroma is the fluid inside the chloroplast.')).toBeNull();
  });
});

describe('the process frame', () => {
  it('is built from a document that describes stages, in document order', () => {
    const { summary } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const flow = buildFlow(summary);
    expect(flow).not.toBeNull();
    expect(flow!.kind).toBe('flow');
    expect(flow!.meta.steps!.length).toBeGreaterThanOrEqual(2);

    // A flow is a chain: n steps, n-1 arrows, each pointing at the next.
    expect(flow!.edges).toHaveLength(flow!.nodes.length - 1);
    flow!.edges.forEach((edge, i) => {
      expect(edge.from).toBe(`f${i}`);
      expect(edge.to).toBe(`f${i + 1}`);
    });
  });

  it('strips the scene-setting lead-in so the step itself leads', () => {
    const { summary } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const flow = buildFlow(summary);
    const first = flow!.meta.steps![0].label;
    expect(first.toLowerCase().startsWith('first')).toBe(false);
    expect(first.toLowerCase().startsWith('then')).toBe(false);
  });

  it('is not built for a document with no process in it', () => {
    const { summary } = analyse(FLAT_NOTE, 'Notes');
    expect(buildFlow(summary)).toBeNull();
  });
});

describe('the comparison frame', () => {
  it('puts the two sides into two columns with their own items', () => {
    const { summary } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const compare = buildComparison(summary);
    expect(compare).not.toBeNull();
    expect(compare!.meta.columns).toHaveLength(2);
    const [left, right] = compare!.meta.columns!;
    expect(left.heading.toLowerCase()).toContain('light');
    expect(right.heading.toLowerCase()).toContain('calvin');
    expect(left.items.length + right.items.length).toBeGreaterThanOrEqual(2);
  });

  it('carries the question the reader would ask', () => {
    const { summary } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const compare = buildComparison(summary);
    expect(compare!.question).toMatch(/how do .+ and .+ differ/i);
  });

  it('is not built when nothing is being contrasted', () => {
    const { summary } = analyse(FLAT_NOTE, 'Notes');
    expect(buildComparison(summary)).toBeNull();
  });
});

describe('the timeline frame', () => {
  it('orders events chronologically, not by document order', () => {
    const { summary } = analyse(TIMELINE_DOC, 'History');
    const timeline = buildTimeline(summary, TIMELINE_DOC);
    expect(timeline).not.toBeNull();
    const years = timeline!.meta.events!.map((e) => e.when);
    expect(years).toEqual(['1998', 'Mar 2004', '2011', '2019', '2024']);
  });

  it('sorts a bare year before a month inside that year', () => {
    const doc = ['Signed in March 2004 after the project began in 2004.'];
    expect(dateSortKey('2004')).toBeLessThan(dateSortKey('Mar 2004'));
  });

  it('is not built from a document with no dates', () => {
    const { summary } = analyse(FLAT_NOTE, 'Notes');
    expect(buildTimeline(summary, FLAT_NOTE)).toBeNull();
  });
});

describe('the hierarchy frame', () => {
  it('uses the document’s own numbering when it has any', () => {
    const doc = ['1 Cell\n1.1 Membrane\n1.2 Cytoplasm\n2 Nucleus\n2.1 Chromatin'];
    const { summary } = analyse(doc, 'Cell');
    const tree = buildHierarchy(summary, doc);
    expect(tree).not.toBeNull();
    expect(tree!.meta.outline!.map((o) => o.level)).toEqual([1, 2, 2, 1, 2]);
    // 1.1 and 1.2 hang off 1, and 2.1 hangs off 2 — never off a sibling.
    expect(tree!.edges).toContainEqual({ from: 'h0', to: 'h1' });
    expect(tree!.edges).toContainEqual({ from: 'h0', to: 'h2' });
    expect(tree!.edges).toContainEqual({ from: 'h3', to: 'h4' });
    expect(tree!.edges).not.toContainEqual({ from: 'h2', to: 'h3' });
  });

  it('falls back to the concept grouping when there is no numbering', () => {
    const { summary } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const tree = buildHierarchy(summary, PHOTOSYNTHESIS);
    if (tree) {
      expect(tree.meta.outline!.length).toBeGreaterThanOrEqual(4);
      expect(tree.meta.outline!.some((o) => o.level === 2)).toBe(true);
    }
  });
});

describe('the frame set', () => {
  it('orders frames the way a lesson builds them', () => {
    const { summary, diagram } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const frames = buildFrames(summary, diagram, PHOTOSYNTHESIS);
    const kinds = frames.map((f) => f.kind);
    expect(kinds[0]).toBe('concept');
    // whatever else appears, the order is fixed
    const order = ['concept', 'flow', 'compare', 'hierarchy', 'timeline'];
    const positions = kinds.map((k) => order.indexOf(k));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('gives every frame a label and the question it answers', () => {
    const { summary, diagram } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    for (const frame of buildFrames(summary, diagram, PHOTOSYNTHESIS)) {
      expect(frame.label.length).toBeGreaterThan(2);
      expect(frame.question.endsWith('?')).toBe(true);
    }
  });

  it('never invents a frame for a document that cannot support one', () => {
    const { summary, diagram } = analyse(FLAT_NOTE, 'Notes');
    const kinds = buildFrames(summary, diagram, FLAT_NOTE).map((f) => f.kind);
    expect(kinds).not.toContain('flow');
    expect(kinds).not.toContain('timeline');
    expect(kinds).not.toContain('compare');
  });
});

describe('the video walks the frames', () => {
  it('gives every frame a scene that narrates it', () => {
    const { script } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    expect(script.frames.length).toBeGreaterThanOrEqual(2);
    for (const frame of script.frames) {
      const scene = script.scenes.find((s) => s.id === frame.sceneId);
      expect(scene, `no scene for frame ${frame.kind}`).toBeTruthy();
      expect(scene!.visual).toBe('diagram');
      expect(scene!.narration.length).toBeGreaterThan(40);
    }
  });

  it('says what a process frame shows, in order', () => {
    const { script } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const flowFrame = script.frames.find((f) => f.kind === 'flow');
    if (!flowFrame) return;
    const scene = script.scenes.find((s) => s.id === flowFrame.sceneId)!;
    expect(scene.narration).toMatch(/starts|first|in order/i);
    expect(scene.narration).toMatch(/then|next|ends with/i);
  });

  it('names both sides when it narrates a comparison', () => {
    const { script } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    const cmp = script.frames.find((f) => f.kind === 'compare');
    if (!cmp) return;
    const scene = script.scenes.find((s) => s.id === cmp.sceneId)!;
    expect(scene.narration).toMatch(/side by side/i);
  });

  it('reads a timeline in date order', () => {
    const { script } = analyse(TIMELINE_DOC, 'History');
    const tl = script.frames.find((f) => f.kind === 'timeline');
    expect(tl).toBeTruthy();
    const scene = script.scenes.find((s) => s.id === tl!.sceneId)!;
    const years = [...scene.narration.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => m[0]);
    expect(years).toEqual([...years].sort());
  });

  it('marks every diagram scene as a place to pause', () => {
    const { script } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    for (const frame of script.frames) {
      const scene = script.scenes.find((s) => s.id === frame.sceneId)!;
      expect(script.pauseAt, `frame ${frame.kind} should be a pause point`).toContain(scene.start);
    }
  });

  it('keeps the timeline monotonic after inserting frame scenes', () => {
    const { script } = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    let t = 0;
    for (const scene of script.scenes) {
      expect(scene.start).toBe(t);
      t += scene.duration;
    }
    expect(script.durationSeconds).toBe(t);
  });
});


describe('the diagram views', () => {
  const frameOf = (kind: string) => {
    const out = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    return { frame: out.frames.find((f) => f.kind === kind), diagram: out.diagram };
  };

  it('draws a flow as numbered steps, each with its page', async () => {
    const { render, screen } = await import('@testing-library/react');
    const React = await import('react');
    const { FlowDiagram } = await import('@/components/study/StudyViews');
    const { frame } = frameOf('flow');
    const { container } = render(React.createElement(FlowDiagram, { frame: frame! }));
    const steps = container.querySelectorAll('.nn-flow-step');
    expect(steps.length).toBe(frame!.meta.steps!.length);
    expect(steps[0].textContent).toContain('1');
    expect(container.querySelectorAll('.nn-flow-page').length).toBe(steps.length);
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(2);
  });

  it('draws a comparison as a two-column table with both headings', async () => {
    const { render } = await import('@testing-library/react');
    const React = await import('react');
    const { CompareDiagram } = await import('@/components/study/StudyViews');
    const { frame } = frameOf('compare');
    const { container, getAllByRole } = render(React.createElement(CompareDiagram, { frame: frame! }));
    expect(getAllByRole('columnheader')).toHaveLength(2);
    const headings = [...container.querySelectorAll('.nn-compare-heading')].map((n) => n.textContent?.toLowerCase());
    expect(headings[0]).toContain('light');
    expect(headings[1]).toContain('calvin');
  });

  it('draws a timeline with the dates in order down the spine', async () => {
    const { render } = await import('@testing-library/react');
    const React = await import('react');
    const { TimelineDiagram } = await import('@/components/study/StudyViews');
    const out = analyse(TIMELINE_DOC, 'History');
    const frame = out.frames.find((f) => f.kind === 'timeline')!;
    const { container } = render(React.createElement(TimelineDiagram, { frame }));
    const whens = [...container.querySelectorAll('.nn-timeline-when')].map((n) => n.textContent);
    expect(whens).toEqual(['1998', 'Mar 2004', '2011', '2019', '2024']);
  });

  it('indents an outline by its level', async () => {
    const { render } = await import('@testing-library/react');
    const React = await import('react');
    const { OutlineDiagram } = await import('@/components/study/StudyViews');
    const doc = ['1 Cell\n1.1 Membrane\n1.2 Cytoplasm\n2 Nucleus'];
    const out = analyse(doc, 'Cell');
    const frame = out.frames.find((f) => f.kind === 'hierarchy')!;
    const { container } = render(React.createElement(OutlineDiagram, { frame }));
    const rows = [...container.querySelectorAll('.nn-outline-row')];
    expect(rows[0].getAttribute('style')).toContain('padding-left: 0');
    expect(rows[1].getAttribute('style')).toContain('padding-left: 22');
  });

  it('renders the right drawing for every kind, with no kind left blank', async () => {
    const { render } = await import('@testing-library/react');
    const React = await import('react');
    const { DiagramView } = await import('@/components/study/StudyViews');
    const out = analyse(PHOTOSYNTHESIS, 'Photosynthesis');
    for (const frame of out.frames) {
      const { container, unmount } = render(React.createElement(DiagramView, { frame, diagram: out.diagram }));
      expect(container.firstChild, `${frame.kind} rendered nothing`).toBeTruthy();
      unmount();
    }
  });
});
