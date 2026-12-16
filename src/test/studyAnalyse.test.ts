import { describe, it, expect } from 'vitest';
import {
  sentences, contentWords, wordFrequency, jaccard,
  summarise, buildDiagram, buildVideoScript, analyse,
} from '@/lib/study/analyse';

const PAGES = [
  `Photosynthesis is the process by which green plants convert light energy into chemical energy.
   It happens in two stages: the light reactions and the Calvin cycle.
   The light reactions take place in the thylakoid membranes of the chloroplast.
   Water is split during the light reactions, releasing oxygen as a by-product.
   The Calvin cycle uses carbon dioxide and ATP to build glucose in the stroma.`,

  `Chlorophyll is the green pigment that absorbs light, mostly in the blue and red bands.
   Thylakoids are stacked into grana, which increase the surface area for absorption.
   The stroma is the fluid surrounding the thylakoids where the Calvin cycle runs.
   ATP and NADPH produced in the light reactions power the Calvin cycle.
   In total, photosynthesis stores energy that every food chain on Earth depends on.`,
];

describe('text preparation', () => {
  it('splits sentences without breaking on decimals', () => {
    const out = sentences('The rate is 3.5 units. Then it doubles. Why?');
    expect(out).toHaveLength(3);
    expect(out[0]).toContain('3.5');
  });

  it('keeps content words and drops stop words', () => {
    const w = contentWords('The plant is in the chloroplast and it grows');
    expect(w).toContain('plant');
    expect(w).toContain('chloroplast');
    expect(w).not.toContain('the');
    expect(w).not.toContain('and');
  });

  it('ranks frequency deterministically and stably', () => {
    const f = wordFrequency('stroma stroma stroma chloroplast chloroplast thylakoid');
    expect(f[0].word).toBe('stroma');
    expect(f[0].count).toBe(3);
    // ties break alphabetically, so repeated runs cannot reorder
    expect(f[1].word).toBe('chloroplast');
    expect(f).toEqual(wordFrequency('stroma stroma stroma chloroplast chloroplast thylakoid'));
  });

  it('scores near-duplicate sentences as similar and unrelated ones as not', () => {
    const a = 'The stroma is the fluid where the Calvin cycle runs';
    const b = 'The Calvin cycle runs in the stroma fluid';
    expect(jaccard(a, b)).toBeGreaterThan(0.5);
    expect(jaccard(a, 'Chlorophyll absorbs blue and red light')).toBeLessThan(0.2);
  });
});

describe('summarise', () => {
  const s = summarise(PAGES);

  it('produces a readable thesis and ordered points', () => {
    expect(s.thesis.length).toBeGreaterThan(20);
    expect(s.keyPoints.length).toBeGreaterThanOrEqual(3);
    expect(s.keyPoints.length).toBeLessThanOrEqual(7);
    // descending by score
    const scores = s.keyPoints.map((p) => p.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it('cites the page every point came from', () => {
    for (const p of s.keyPoints) {
      expect(p.page).toBeGreaterThanOrEqual(1);
      expect(p.page).toBeLessThanOrEqual(PAGES.length);
    }
  });

  it('never repeats near-identical points', () => {
    for (let i = 0; i < s.keyPoints.length; i++) {
      for (let j = i + 1; j < s.keyPoints.length; j++) {
        expect(jaccard(s.keyPoints[i].text, s.keyPoints[j].text)).toBeLessThanOrEqual(0.76);
      }
    }
  });

  it('extracts recurring terms with the sentence they came from', () => {
    expect(s.terms.length).toBeGreaterThan(0);
    for (const t of s.terms) {
      expect(t.context.toLowerCase()).toContain(t.term);
      expect(t.page).toBeGreaterThanOrEqual(1);
    }
    // stroma appears on both pages, so it must be found
    expect(s.terms.map((t) => t.term)).toContain('stroma');
  });

  it('asks questions that can be answered from the text', () => {
    expect(s.questions.length).toBeGreaterThan(0);
    for (const q of s.questions) {
      expect(q.text.endsWith('?')).toBe(true);
      expect(q.hint.length).toBeGreaterThan(0);
    }
  });

  it('is deterministic — the same input twice gives byte-identical output', () => {
    expect(JSON.stringify(summarise(PAGES))).toBe(JSON.stringify(summarise(PAGES)));
  });

  it('survives empty and junk input without throwing', () => {
    for (const input of [[], [''], ['   '], ['a'], ['!!!'], ['1 2 3']]) {
      const out = summarise(input);
      expect(out.keyPoints).toEqual([]);
      expect(typeof out.thesis).toBe('string');
    }
  });

  it('handles a very long document without blowing up', () => {
    const long = Array.from({ length: 50 }, (_, i) =>
      `Section ${i} explains a distinct mechanism with its own vocabulary word${i} and enough words to score.`,
    );
    const out = summarise(long);
    expect(out.wordCount).toBeGreaterThan(300);
    expect(out.keyPoints.length).toBeLessThanOrEqual(7);
  });
});

describe('buildDiagram', () => {
  const s = summarise(PAGES);
  const d = buildDiagram(s, 'Photosynthesis');

  it('puts the title at the centre and one branch per real idea', () => {
    expect(d.nodes[0].id).toBe('root');
    expect(d.nodes[0].label).toBe('Photosynthesis');
    const branches = d.nodes.filter((n) => n.depth === 1);
    // branches are concepts now, not sentences: at most one per idea, never
    // more than there are points, and never empty.
    expect(branches.length).toBeGreaterThan(0);
    expect(branches.length).toBeLessThanOrEqual(Math.min(6, s.keyPoints.length));
    expect(branches.length).toBe(Math.min(6, s.concepts.length));
  });

  it('names branches with the document\'s recurring phrases where it has them', () => {
    const labels = d.nodes.filter((n) => n.depth === 1).map((n) => n.label.toLowerCase());
    // both phrases recur in this fixture; grouping by them is what turns the
    // map from a star of seven sentences into a map of four ideas
    expect(labels.some((l) => l.includes('calvin cycle'))).toBe(true);
    expect(labels.some((l) => l.includes('light reactions'))).toBe(true);
    expect(labels.some((l) => l.includes('photosynthesis'))).toBe(true);
  });

  it('groups points that share a phrase onto one branch', () => {
    // three of the seven points mention the Calvin cycle and must not each
    // become their own branch
    expect(d.nodes.filter((n) => n.depth === 1).length).toBeLessThan(s.keyPoints.length);
    const calvin = s.concepts.find((c) => c.phrase.toLowerCase() === 'calvin cycle');
    expect(calvin?.members.length).toBeGreaterThanOrEqual(2);
  });

  it('never shows a branch name cut off mid-sentence', () => {
    for (const n of d.nodes) expect(n.label).not.toMatch(/\s(is|are|was|the|of|to)$/);
  });

  it('never repeats a leaf under two branches', () => {
    const leaves = d.nodes.filter((n) => n.depth === 2).map((n) => n.label.toLowerCase());
    expect(new Set(leaves).size).toBe(leaves.length);
    // "Calvin" and "Cycle" were once two separate leaves of the same idea
    expect(leaves.includes('calvin') && leaves.includes('cycle')).toBe(false);
  });

  it('only connects nodes that exist', () => {
    const ids = new Set(d.nodes.map((n) => n.id));
    for (const e of d.edges) {
      expect(ids.has(e.from)).toBe(true);
      expect(ids.has(e.to)).toBe(true);
    }
  });

  it('reaches every node from the root — no orphans', () => {
    const adj = new Map<string, string[]>();
    for (const e of d.edges) adj.set(e.from, [...(adj.get(e.from) ?? []), e.to]);
    const seen = new Set<string>(['root']);
    const queue = ['root'];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const next of adj.get(cur) ?? []) {
        if (!seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    expect(seen.size).toBe(d.nodes.length);
  });

  it('labels branches with short phrases, not whole sentences', () => {
    for (const n of d.nodes.filter((x) => x.depth > 0)) {
      expect(n.label.length).toBeLessThanOrEqual(34);
    }
  });
});

describe('buildVideoScript', () => {
  const s = summarise(PAGES);
  const d = buildDiagram(s, 'Photosynthesis');
  const v = buildVideoScript(s, d, 'Photosynthesis');

  it('has ordered, non-overlapping timestamps', () => {
    let expected = 0;
    for (const scene of v.scenes) {
      expect(scene.start).toBe(expected);
      expect(scene.duration).toBeGreaterThan(0);
      expected += scene.duration;
    }
    expect(v.durationSeconds).toBeGreaterThanOrEqual(expected - 1);
  });

  it('every scene has narration worth speaking and a visual', () => {
    for (const scene of v.scenes) {
      expect(scene.narration.length).toBeGreaterThan(20);
      expect(['title', 'points', 'diagram', 'terms', 'recap']).toContain(scene.visual);
    }
  });

  it('opens with a title and ends with a recap', () => {
    expect(v.scenes[0].visual).toBe('title');
    expect(v.scenes[v.scenes.length - 1].visual).toBe('recap');
  });

  it('marks pause points that land on real scene starts, sorted and unique', () => {
    expect(v.pauseAt.length).toBeGreaterThan(0);
    const starts = new Set(v.scenes.map((sc) => sc.start));
    for (const p of v.pauseAt) expect(starts.has(p)).toBe(true);
    expect([...v.pauseAt]).toEqual([...v.pauseAt].sort((a, b) => a - b));
    expect(new Set(v.pauseAt).size).toBe(v.pauseAt.length);
  });

  it('mentions every branch of the map when it narrates the map', () => {
    // Diagram scenes now come from the frame set, and the map's scene names
    // its branches in prose rather than reading a comma-separated list. The
    // frames are supplied through analyse(), which is the only caller that
    // knows what the document supports.
    const full = analyse(PAGES, 'Photosynthesis');
    const mapFrame = full.script.frames.find((f) => f.kind === 'concept');
    expect(mapFrame).toBeTruthy();
    const scene = full.script.scenes.find((x) => x.id === mapFrame!.sceneId);
    expect(scene).toBeTruthy();
    const spoken = scene!.narration.toLowerCase();
    for (const b of full.diagram.nodes.filter((n) => n.depth === 1)) {
      expect(spoken).toContain(b.label.toLowerCase());
    }
  });

  it('is deterministic', () => {
    expect(JSON.stringify(buildVideoScript(summarise(PAGES), buildDiagram(summarise(PAGES), 'X'), 'Photosynthesis')))
      .toBe(JSON.stringify(buildVideoScript(summarise(PAGES), buildDiagram(summarise(PAGES), 'X'), 'Photosynthesis')));
  });
});

/**
 * The "summary, not a video" complaint, pinned.
 *
 * The revision cut is allowed to be short. The detail cut is not: it exists
 * precisely because the short one was not the thing people asked for. These
 * tests assert the properties that make the difference visible — more scenes,
 * longer runtime, every idea present, and every scene carrying the sentences
 * it narrates rather than one representative bullet.
 */
describe('buildVideoScript — detail mode', () => {
  const summary = summarise(PAGES);
  const diagram = buildDiagram(summary, 'Photosynthesis');
  const short = buildVideoScript(summary, diagram, 'Photosynthesis');
  const full = buildVideoScript(summary, diagram, 'Photosynthesis', [], { detail: true });

  it('runs longer and has more chapters than the revision cut', () => {
    expect(full.scenes.length).toBeGreaterThan(short.scenes.length);
    expect(full.durationSeconds).toBeGreaterThan(short.durationSeconds);
  });

  it('keeps every idea the digest found, not the first five', () => {
    const revisionIdeas = short.scenes.filter((s) => s.visual === 'points').length;
    const fullIdeas = full.scenes.filter((s) => s.visual === 'points').length;
    expect(fullIdeas).toBeGreaterThanOrEqual(revisionIdeas);
    if (summary.concepts.length > 5) expect(fullIdeas).toBeGreaterThan(revisionIdeas);
  });

  it('keeps an idea in one scene instead of splitting it at two sentences', () => {
    // Detail scenes may carry more than the two bullets the revision cut caps
    // itself at; that cap is the "slideshow" cadence this mode exists to drop.
    const widestFull = Math.max(...full.scenes.map((s) => s.bullets.length));
    const widestShort = Math.max(...short.scenes.map((s) => s.bullets.length));
    expect(widestFull).toBeGreaterThanOrEqual(widestShort);
  });

  it('still has ordered timestamps and a real narration on every scene', () => {
    let expected = 0;
    for (const scene of full.scenes) {
      expect(scene.start).toBe(expected);
      expect(scene.narration.length).toBeGreaterThan(20);
      expected += scene.duration;
    }
    expect(full.scenes[0].visual).toBe('title');
    expect(full.scenes[full.scenes.length - 1].visual).toBe('recap');
  });

  it('says it is a full walkthrough, not "about" a number of minutes', () => {
    expect(full.scenes[0].narration).toContain('walked through in full');
  });

  it('reaches the same digest from analyse(), frames and all', () => {
    // analyse() supplies the diagram frames, so it always has at least as many
    // scenes as a bare buildVideoScript() call on the same summary.
    const viaAnalyse = analyse(PAGES, 'Photosynthesis', { detail: true });
    expect(viaAnalyse.detail).toBe(true);
    const withoutFrames = buildVideoScript(viaAnalyse.summary, viaAnalyse.diagram, 'Photosynthesis', [], { detail: true });
    expect(viaAnalyse.script.scenes.length).toBeGreaterThanOrEqual(withoutFrames.scenes.length);
    expect(analyse(PAGES, 'X').detail).toBe(false);
    // and the default path must be unchanged: omitting the option and passing
    // detail:false have to produce the identical script, byte for byte.
    const implicit = analyse(PAGES, 'Photosynthesis');
    const explicit = analyse(PAGES, 'Photosynthesis', { detail: false });
    expect(implicit.detail).toBe(false);
    expect(JSON.stringify(implicit.script)).toBe(JSON.stringify(explicit.script));
  });
});

describe('analyse', () => {
  it('returns all three artefacts from one call', () => {
    const out = analyse(PAGES, 'Photosynthesis');
    expect(out.summary.keyPoints.length).toBeGreaterThan(0);
    expect(out.diagram.nodes.length).toBeGreaterThan(1);
    expect(out.script.scenes.length).toBeGreaterThan(2);
  });
});
