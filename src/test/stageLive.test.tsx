// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { VideoStage } from '@/components/study/StudyViews';
import { analyse, buildDiagram, buildVideoScript, summarise, type Scene } from '@/lib/study/analyse';

/**
 * The end of "it is just a static card with narration".
 *
 * These tests render the real component and read the transform it emits at two
 * different times in the same scene. If the camera were decorative — a CSS
 * animation, a class that changes once — the two transforms would be identical.
 * They are the acceptance criterion the user actually stated, expressed as an
 * assertion instead of an opinion.
 */
const PAGES = [
  `Photosynthesis is the process by which green plants convert light energy into chemical energy.
   It happens in two stages: the light reactions and the Calvin cycle.
   The light reactions take place in the thylakoid membranes of the chloroplast.`,
];

const summary = summarise(PAGES);
const diagram = buildDiagram(summary, 'Photosynthesis');
const script = buildVideoScript(summary, diagram, 'Photosynthesis');
const points: Scene = script.scenes.find((s) => s.visual === 'points') ?? script.scenes[1];

function cameraAt(time: number): string {
  const { container, unmount } = render(
    <VideoStage scene={points} script={script} time={time} playing diagram={diagram} />,
  );
  const cam = container.querySelector('.nn-stage-camera') as HTMLElement | null;
  expect(cam).toBeTruthy();
  const style = cam!.getAttribute('style') ?? '';
  unmount();
  return style;
}

describe('the stage actually moves', () => {
  it('renders a camera element carrying a transform', () => {
    const style = cameraAt(points.start + 1);
    expect(style).toMatch(/scale\(/);
    expect(style).toMatch(/translate3d\(/);
  });

  it('is in a different position two seconds later in the same scene', () => {
    const a = cameraAt(points.start + 0.5);
    const b = cameraAt(points.start + Math.min(4, points.duration - 0.5));
    expect(a).not.toBe(b);
  });

  it('renders the grid that gives the camera something to move against', () => {
    const { container } = render(
      <VideoStage scene={points} script={script} time={points.start + 1} playing diagram={diagram} />,
    );
    expect(container.querySelector('.nn-stage-grid')).toBeTruthy();
  });

  it('marks words as spoken over time, not all at once', () => {
    const early = render(
      <VideoStage scene={points} script={script} time={points.start + 0.2} playing diagram={diagram} />,
    );
    const spokenEarly = early.container.querySelectorAll('.nn-word.is-spoken').length;
    early.unmount();

    const late = render(
      <VideoStage scene={points} script={script} time={points.start + Math.min(6, points.duration - 0.2)} playing diagram={diagram} />,
    );
    const spokenLate = late.container.querySelectorAll('.nn-word.is-spoken').length;
    expect(spokenLate).toBeGreaterThan(spokenEarly);
  });

  it('lands on the same frame when the same time is asked for twice', () => {
    expect(cameraAt(points.start + 2)).toBe(cameraAt(points.start + 2));
  });
});

/**
 * "Detail" has to be visible, not just longer.
 *
 * A mode that adds runtime by padding the same frames would satisfy a duration
 * check and still look like the thing the user rejected. These assert the
 * shape: more distinct frames, and — in the points scenes specifically — text
 * that changes on screen from one scene to the next instead of a heading held
 * over a paragraph for half a minute.
 */
describe('detail mode cuts a lesson, not a longer trailer', () => {
  const long = [
    `Photosynthesis is the process by which green plants convert light energy into chemical energy.
     It happens in two stages: the light reactions and the Calvin cycle.
     The light reactions take place in the thylakoid membranes of the chloroplast.
     Water is split during the light reactions, releasing oxygen as a by-product.
     The Calvin cycle uses carbon dioxide and ATP to build glucose in the stroma.
     Chlorophyll absorbs light mostly in the blue and red bands.
     Thylakoids are stacked into grana to increase the surface area.
     ATP and NADPH from the light reactions power the Calvin cycle.`,
  ];
  const s = summarise(long);
  const d = buildDiagram(s, 'Photosynthesis');
  const revision = buildVideoScript(s, d, 'Photosynthesis');
  const detail = buildVideoScript(s, d, 'Photosynthesis', [], { detail: true });
  const bulletsOf = (v: typeof revision) => v.scenes.filter((x) => x.visual === 'points').map((x) => x.bullets.join(' | '));

  it('never repeats a frame’s text back to back', () => {
    const lines = bulletsOf(detail);
    for (let i = 1; i < lines.length; i++) expect(lines[i]).not.toBe(lines[i - 1]);
  });

  it('gives each detail scene its own heading rather than reusing one', () => {
    const heads = detail.scenes.filter((x) => x.visual === 'points').map((x) => x.title);
    // a continued part is labelled "(n of m)", so identical titles are a bug
    expect(new Set(heads).size).toBe(heads.length);
  });

  it('keeps narration and bullets in agreement', () => {
    for (const scene of detail.scenes) {
      if (scene.visual !== 'points') continue;
      // every bullet must be sayable: it appears in the narration, possibly
      // behind a connective
      for (const b of scene.bullets) {
        const head = b.split(/\s+/).slice(0, 4).join(' ');
        expect(scene.narration).toContain(head);
      }
    }
  });

  it('is longer in every dimension the user can see', () => {
    expect(detail.scenes.length).toBeGreaterThan(revision.scenes.length);
    expect(detail.durationSeconds).toBeGreaterThan(revision.durationSeconds);
  });
});

/**
 * Chapter names, because a lesson is navigated by them.
 *
 * The failure mode this pins is subtle but corrosive: when subject extraction
 * misses a verb it does not crash, it returns the first four words of the
 * sentence. The walkthrough then has a chapter called "Metaphase chromosomes
 * line along", which looks like text that leaked rather than a title, and the
 * chapter list stops being usable for navigating a five-minute video.
 */
describe('chapters are named, not truncated', () => {
  const biology = [
    `Cell division is the process by which one cell becomes two.
     Mitosis produces two genetically identical daughter cells.
     The cell cycle has two main phases: interphase and the mitotic phase.
     In prophase the chromosomes condense and the nuclear envelope breaks down.
     In metaphase chromosomes line up along the equator of the cell.
     Anaphase pulls the sister chromatids to opposite poles.
     Telophase reforms the nuclear envelope around each set of chromosomes.
     Cytokinesis then divides the cytoplasm into two separate cells.
     Errors in this process can produce aneuploidy, a cell with the wrong chromosome number.`,
  ];
  const detail = analyse(biology, 'Cell Division', { detail: true });
  const titles = detail.script.scenes.filter((x) => x.visual === 'points').map((x) => x.title);

  it('never uses a subject line as a heading', () => {
    for (const t of titles) expect(t).not.toMatch(/\b(line along|up along|out of|then divides)\b/i);
  });

  it('does not open a heading with a preposition, article or pronoun', () => {
    for (const t of titles) {
      const first = t.replace(/\s*\(\d+ of \d+\)$/, '').split(/\s+/)[0];
      expect(first).not.toMatch(/^(in|during|after|before|at|on|by|for|with|from|the|a|an|this|these|it|they)$/i);
    }
  });

  it('keeps headings short enough to read in a chapter list', () => {
    for (const t of titles) expect(t.length).toBeLessThanOrEqual(40);
  });

  it('still produces one scene per sentence, which is what "detail" means', () => {
    // nine usable sentences in, at least nine point scenes out
    expect(detail.script.scenes.filter((x) => x.visual === 'points').length).toBeGreaterThanOrEqual(9);
  });
});
