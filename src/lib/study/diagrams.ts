// ============================================================
// NikNote Study Studio — diagrams, more than one of them.
//
// The concept map answered "what is this document about". It did not answer the
// three other questions a reader actually has:
//
//   how does this process run?          → a FLOW of numbered steps
//   how do these two things differ?     → a COMPARISON of two columns
//   what happened, and in what order?   → a TIMELINE
//   what sits inside what?              → a HIERARCHY
//   what is this about?                 → the existing CONCEPT MAP
//
// Each kind is built only when the text genuinely supports it. A document with
// no dates gets no timeline; a document with no contrast gets no comparison.
// Inventing a diagram to fill a slot is worse than showing fewer diagrams,
// because the reader trusts the frame to mean something.
//
// Everything here is pure, deterministic and unit-tested. No DOM, no model.
// ============================================================

import type { Summary, Diagram, DiagramNode, DiagramEdge, KeyPoint } from './analyse';
import { sentences } from './analyse';

/** Every shape a Study Studio diagram can take. */
export type DiagramKind = 'concept' | 'flow' | 'compare' | 'timeline' | 'hierarchy' | 'chart';

export interface DiagramFrame {
  kind: DiagramKind;
  /** Short name for the tab: "Concept map", "Process", "Compare", … */
  label: string;
  /** One sentence telling the reader what this frame answers. */
  question: string;
  /** The nodes and edges, in the same shape the concept map already uses. */
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  /**
   * Extra structure the renderer needs, and that does not fit a node graph:
   * step order for a flow, two columns for a comparison, dates for a timeline.
   */
  meta: DiagramMeta;
}

export interface DiagramMeta {
  /** flow: the steps in order. */
  steps?: { label: string; page: number }[];
  /** compare: the two sides. */
  columns?: { heading: string; items: string[] }[];
  /** timeline: dated events. */
  events?: { when: string; label: string; page: number }[];
  /** hierarchy: depth-first outline, each entry with its indent level. */
  outline?: { label: string; level: number; page: number }[];
  /**
   * chart: numbers the document states, as bars.
   *
   * `value` is always the parsed quantity and `unit` what it counted, so the
   * axis label reads "42%" rather than "42" — a bar chart with a bare number
   * is a lie about what was measured.
   */
  series?: { label: string; value: number; unit: string; page: number }[];
}

// -------------------------------------------------------------- detection --

/**
 * Process cues.
 *
 * A process is text that describes something happening in order. The cues are
 * verbs of sequence and change, not nouns: "first", "then", "finally", "starts
 * with", "converts", "breaks down". A document that merely lists facts has none
 * of these, and correctly gets no flow diagram.
 */
const SEQUENCE_CUES = /\b(first|firstly|second|secondly|third|next|then|after(?:wards)?|before|finally|lastly|starts? with|begins? with|followed by|leads? to|results? in|converts?|turns? into|breaks? down|splits?|releases?|produces?|moves? to|passes? through|stage|step)\b/i;

/**
 * Contrast cues for a comparison.
 *
 * Two kinds, and both are needed: explicit contrast ("whereas", "unlike",
 * "in contrast"), and the pair pattern "X …, Y …" where the document sets two
 * things against each other. Only the first kind is reliable, so the second is
 * used to build the two columns once a contrast has already been found.
 */
const CONTRAST_CUE = /\b(whereas|unlike|in contrast|on the other hand|however|but|while|although|difference|differs?|compared? (?:to|with)|rather than|instead of|both .+ and)\b/i;

/**
 * Date shapes that are safe to lift: years, "12 March 2026", "March 2026",
 * "2026-03-12", "12/03/2026". A bare number is not a date, and pretending it is
 * is how a timeline ends up full of rupee amounts.
 */
const DATE_PATTERNS: { re: RegExp; clean: (m: RegExpMatchArray) => string }[] = [
  { re: /\b(\d{4}-\d{2}-\d{2})\b/, clean: (m) => m[1] },
  {
    re: /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i,
    clean: (m) => `${m[2].slice(0, 3)} ${m[1]}, ${m[3]}`,
  },
  {
    re: /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i,
    clean: (m) => `${m[1].slice(0, 3)} ${m[2]}`,
  },
  { re: /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/, clean: (m) => `${m[1]}/${m[2]}/${m[3]}` },
  // A year last, because "in 1947" is a date but "1,947 people" is not: the
  // boundary and the absence of a thousands separator keep them apart.
  { re: /\b(1[5-9]\d{2}|20\d{2})\b/, clean: (m) => m[1] },
];

export function findDate(text: string): string | null {
  for (const { re, clean } of DATE_PATTERNS) {
    const m = text.match(re);
    if (m) return clean(m);
  }
  return null;
}

/** Does this sentence read as part of a process? */
export function looksSequential(text: string): boolean {
  return SEQUENCE_CUES.test(text);
}

/** Does this sentence set two things against each other? */
export function looksContrasting(text: string): boolean {
  return CONTRAST_CUE.test(text);
}

// ------------------------------------------------------------------ frames --

/** A label short enough for a diagram box, ending on a word. */
function boxLabel(text: string, max = 44): string {
  const clean = text.replace(/\s+/g, ' ').replace(/^[\s"“'(]+|[\s.,;:!?)]+$/g, '').trim();
  if (clean.length <= max) return clean.charAt(0).toUpperCase() + clean.slice(1);
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  const keep = cut.slice(0, space > 12 ? space : max);
  return `${keep.charAt(0).toUpperCase() + keep.slice(1)}…`;
}

/**
 * The process diagram.
 *
 * Built from sequential sentences in document order — order is the whole point,
 * so the points are NOT re-sorted by score. Each step is a numbered node joined
 * to the next, and the first step carries the name the text gives the process.
 */
export function buildFlow(summary: Summary): DiagramFrame | null {
  const steps: { label: string; page: number }[] = [];

  for (const point of summary.keyPoints) {
    if (!looksSequential(point.text)) continue;
    const label = boxLabel(stripLeadIn(point.text));
    if (!label) continue;
    // One step per idea: a near-duplicate of an earlier step is not a new stage.
    if (steps.some((s) => similar(s.label, label))) continue;
    steps.push({ label, page: point.page });
    if (steps.length >= 6) break;
  }

  if (steps.length < 2) return null;

  const nodes: DiagramNode[] = steps.map((s, i) => ({
    id: `f${i}`,
    label: s.label,
    depth: i === 0 ? 0 : 1,
    page: s.page,
  }));
  const edges: DiagramEdge[] = steps.slice(1).map((_, i) => ({ from: `f${i}`, to: `f${i + 1}` }));

  return {
    kind: 'flow',
    label: 'Process',
    question: 'In what order does this happen?',
    nodes,
    edges,
    meta: { steps },
  };
}

/**
 * The comparison diagram.
 *
 * A contrast sentence names both sides: "X is …, whereas Y is …". The halves
 * become the two column headings, and every further sentence that mentions
 * either side becomes a row. When no sentence carries a clean pair, the frame
 * is not built — an empty two-column table is worse than none.
 */
export function buildComparison(summary: Summary): DiagramFrame | null {
  const contrast = summary.keyPoints.find((p) => looksContrasting(p.text) && splitContrast(p.text) !== null);
  if (!contrast) return null;
  const pair = splitContrast(contrast.text);
  if (!pair) return null;

  const [leftRaw, rightRaw] = pair;
  const left = boxLabel(leftRaw, 34);
  const right = boxLabel(rightRaw, 34);
  if (!left || !right || similar(left, right)) return null;

  // The two sides need names to match against. Take the most distinctive word
  // of each heading — "Light reactions" → "light", "Calvin cycle" → "calvin".
  const leftKey = distinctiveWord(left);
  const rightKey = distinctiveWord(right);
  if (!leftKey || !rightKey || leftKey === rightKey) return null;

  const rows: { left: string; right: string }[] = [];
  for (const point of [contrast, ...summary.keyPoints]) {
    const text = point.text.toLowerCase();
    const hasLeft = text.includes(leftKey);
    const hasRight = text.includes(rightKey);
    if (!hasLeft && !hasRight) continue;
    const label = boxLabel(point.text, 62);
    if (rows.some((r) => similar(r.left, label) || similar(r.right, label))) continue;
    if (hasLeft && !hasRight) rows.push({ left: label, right: '' });
    else if (hasRight && !hasLeft) rows.push({ left: '', right: label });
  }

  if (rows.length < 2) return null;

  const nodes: DiagramNode[] = [
    { id: 'cmp-l', label: left, depth: 1, page: contrast.page },
    { id: 'cmp-r', label: right, depth: 1, page: contrast.page },
  ];
  const edges: DiagramEdge[] = [];

  return {
    kind: 'compare',
    label: 'Compare',
    question: `How do ${left} and ${right} differ?`,
    nodes,
    edges,
    meta: { columns: [{ heading: left, items: rows.map((r) => r.left).filter(Boolean) }, { heading: right, items: rows.map((r) => r.right).filter(Boolean) }] },
  };
}

/**
 * Split a contrast sentence into its two sides.
 *
 * "Light reactions happen in the thylakoid, whereas the Calvin cycle happens in
 * the stroma" → ["Light reactions happen in the thylakoid", "the Calvin cycle
 * happens in the stroma"]. Splitting on "whereas" and friends keeps each side's
 * verb, which is what makes a comparison readable; splitting off just the nouns
 * would give two labels and no statement.
 */
export function splitContrast(text: string): [string, string] | null {
  const markers = /\s*(?:,|;)?\s*\b(whereas|while|but|unlike|in contrast to|in contrast|on the other hand|compared to|instead of|rather than)\b\s*/i;
  const parts = text.split(markers);
  if (parts.length < 3) return null;
  const left = parts[0].trim();
  const right = parts.slice(2).join(' ').trim();
  if (left.split(/\s+/).length < 3 || right.split(/\s+/).length < 3) return null;
  return [left, right];
}

/**
 * The timeline.
 *
 * Every sentence that carries a year or a full date, in chronological order.
 * Sorting matters: a document usually presents causes before effects, and a
 * timeline that keeps document order is just a list with numbers in it.
 */
export function buildTimeline(summary: Summary, pages: string[]): DiagramFrame | null {
  const events: { when: string; label: string; page: number; sortKey: number }[] = [];

  const add = (text: string, page: number) => {
    const when = findDate(text);
    if (!when) return;
    const label = boxLabel(text, 58);
    if (!label) return;
    if (events.some((e) => similar(e.label, label) || (e.when === when && similar(e.label, label)))) return;
    events.push({ when, label, page, sortKey: dateSortKey(when) });
  };

  for (const point of summary.keyPoints) add(point.text, point.page);
  // Short pages (a one-line note per date) never become key points, so scan the
  // page text too — but only its sentences, never raw fragments.
  if (events.length < 3) {
    pages.forEach((pageText, i) => {
      for (const s of sentences(pageText)) {
        if (s.split(/\s+/).length < 4) continue;
        add(s, i + 1);
        if (events.length >= 8) break;
      }
    });
  }

  if (events.length < 2) return null;
  events.sort((a, b) => a.sortKey - b.sortKey);

  const nodes: DiagramNode[] = events.map((e, i) => ({ id: `t${i}`, label: e.label, depth: i, page: e.page }));
  const edges: DiagramEdge[] = events.slice(1).map((_, i) => ({ from: `t${i}`, to: `t${i + 1}` }));

  return {
    kind: 'timeline',
    label: 'Timeline',
    question: 'What happened, and in what order?',
    nodes,
    edges,
    meta: { events: events.map(({ when, label, page }) => ({ when, label, page })) },
  };
}

/**
 * The hierarchy.
 *
 * Uses the document's own numbering when it has any: "1.2 Chloroplast" sits
 * under "1 Cell", not beside it. Where there is no numbering, the concept
 * grouping already computed for the map becomes the outline — that is a real
 * two-level structure drawn from recurring phrases, not a guess.
 */
export function buildHierarchy(summary: Summary, pages: string[]): DiagramFrame | null {
  const outline: { label: string; level: number; page: number }[] = [];
  const numbered = /^\s*(\d+(?:\.\d+)*)[.)]?\s+(.{3,80})$/;

  pages.forEach((pageText, i) => {
    for (const line of pageText.split(/\n+/)) {
      const m = line.match(numbered);
      if (!m) continue;
      const level = m[1].split('.').length; // "1" → 1, "1.2" → 2, "1.2.3" → 3
      const label = boxLabel(m[2], 52);
      if (!label) continue;
      if (outline.some((o) => similar(o.label, label))) continue;
      outline.push({ label, level, page: i + 1 });
      if (outline.length >= 12) break;
    }
  });

  if (outline.length >= 3) {
    const nodes: DiagramNode[] = outline.map((o, i) => ({ id: `h${i}`, label: o.label, depth: o.level - 1, page: o.page }));
    const edges: DiagramEdge[] = [];
    // Each entry hangs off the nearest previous entry one level up.
    const stack: number[] = [];
    outline.forEach((o, i) => {
      while (stack.length && outline[stack[stack.length - 1]].level >= o.level) stack.pop();
      if (stack.length) edges.push({ from: `h${stack[stack.length - 1]}`, to: `h${i}` });
      stack.push(i);
    });
    return { kind: 'hierarchy', label: 'Outline', question: 'What sits inside what?', nodes, edges, meta: { outline } };
  }

  // No numbering: fall back to the concept grouping, which is the document's
  // real two-level shape even when the author never wrote a number.
  if (summary.concepts.length >= 2) {
    const rows: { label: string; level: number; page: number }[] = [];
    for (const idea of summary.concepts.slice(0, 5)) {
      const point = summary.keyPoints[idea.members[0]];
      if (!point) continue;
      const heading = idea.phrase || boxLabel(point.text, 40);
      rows.push({ label: boxLabel(heading, 48), level: 1, page: point.page });
      for (const m of idea.members.slice(1, 3)) {
        const child = summary.keyPoints[m];
        if (child) rows.push({ label: boxLabel(child.text, 54), level: 2, page: child.page });
      }
    }
    if (rows.length >= 4) {
      const nodes: DiagramNode[] = rows.map((o, i) => ({ id: `h${i}`, label: o.label, depth: o.level - 1, page: o.page }));
      const edges: DiagramEdge[] = [];
      const stack: number[] = [];
      rows.forEach((o, i) => {
        while (stack.length && rows[stack[stack.length - 1]].level >= o.level) stack.pop();
        if (stack.length) edges.push({ from: `h${stack[stack.length - 1]}`, to: `h${i}` });
        stack.push(i);
      });
      return { kind: 'hierarchy', label: 'Outline', question: 'What sits inside what?', nodes, edges, meta: { outline: rows } };
    }
  }

  return null;
}

/**
 * Every frame the document supports, in the order a lesson would use them:
 * the map first (what is this), then the process, then the comparison, then the
 * outline, then the timeline (what happened). Frames that do not apply are
 * simply absent.
 */
/**
 * Numbers, drawn.
 *
 * Until now the only diagram kinds were structural — map, flow, contrast,
 * timeline, outline. All of them arrange words, so a lesson about a budget or
 * an exam scorecard came out as five pictures of nouns. A document that states
 * "42% of students", "1.2 lakh tonnes", "three times more" is making a
 * quantitative claim, and the only honest picture of a quantity is a bar whose
 * length is proportional to it.
 *
 * Two rules keep this from inventing data:
 *   - every bar is a number that literally appears in a key point, with the
 *     sentence it came from kept as the label;
 *   - bars are only drawn when at least two values are comparable, because one
 *     bar is a stat, not a chart, and a chart of one number is decoration.
 */
export function buildChart(summary: Summary): DiagramFrame | null {
  const found: { raw: string; value: number; unit: string; label: string; page: number }[] = [];

  for (const kp of summary.keyPoints) {
    // Match "42%", "1,200", "1.2 lakh", "3 crore", "$40". The unit is whatever
    // followed the digits, and matters as much as the digits: percentages,
    // money and counts cannot share an axis, so they are grouped below.
    const re = /(₹|\$)?\s*(\d[\d,]*(?:\.\d+)?)\s*(%|percent|lakh|crore|million|billion|thousand|kg|km|million tonnes)?/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(kp.text)) !== null) {
      const value = Number(m[2].replace(/,/g, ''));
      if (!Number.isFinite(value) || value === 0) continue;
      // Bare years and page numbers are not data. A four-digit number between
      // 1900 and 2100 with no unit is a date, and charting dates as bars is the
      // classic way to produce a meaningless graph.
      if (!m[3] && value >= 1900 && value <= 2100) continue;
      const unit = (m[3] ?? (m[1] ? 'money' : 'count')).toLowerCase();
      // The label is the noun phrase around the number, trimmed to something a
      // bar can carry. Falling back to the whole sentence is fine: it is still
      // the true source of the number.
      const sentence = kp.text.trim();
      const label = sentence.length > 46 ? `${sentence.slice(0, 43).trimEnd()}…` : sentence;
      found.push({ raw: m[0].trim(), value, unit, label, page: kp.page });
      break; // one number per sentence, or a sentence with three numbers becomes three bars of the same label
    }
  }

  if (found.length < 2) return null;

  // Only group values that share a unit. Mixing 42% and 1,200 tonnes on one
  // axis is not a comparison, it is a rescaling of one number into noise.
  const byUnit = new Map<string, typeof found>();
  for (const f of found) {
    const list = byUnit.get(f.unit) ?? [];
    list.push(f);
    byUnit.set(f.unit, list);
  }
  let best: typeof found = [];
  for (const list of byUnit.values()) if (list.length > best.length) best = list;
  if (best.length < 2) return null;

  const series = best
    .slice(0, 6)
    .sort((a, b) => b.value - a.value)
    .map((f) => ({ label: f.label, value: f.value, unit: f.unit, page: f.page }));

  const question =
    series[0].unit === '%'
      ? 'How do the percentages compare?'
      : 'How do the numbers compare?';

  return {
    kind: 'chart',
    label: 'Numbers',
    question,
    nodes: [],
    edges: [],
    meta: { series },
  };
}

export function buildFrames(summary: Summary, conceptMap: Diagram, pages: string[]): DiagramFrame[] {
  const frames: DiagramFrame[] = [];

  if (conceptMap.nodes.length > 1) {
    const branches = conceptMap.nodes.filter((n) => n.depth === 1).map((n) => n.label);
    frames.push({
      kind: 'concept',
      label: 'Concept map',
      question: 'What is this document about?',
      nodes: conceptMap.nodes,
      edges: conceptMap.edges,
      meta: { columns: branches.length ? [{ heading: 'Branches', items: branches }] : undefined },
    });
  }

  const flow = buildFlow(summary);
  if (flow) frames.push(flow);

  const compare = buildComparison(summary);
  if (compare) frames.push(compare);

  const hierarchy = buildHierarchy(summary, pages);
  if (hierarchy) frames.push(hierarchy);

  const chart = buildChart(summary);
  if (chart) frames.push(chart);

  const timeline = buildTimeline(summary, pages);
  if (timeline) frames.push(timeline);

  return frames;
}

// ----------------------------------------------------------------- helpers --

/** Dates sort by the fields they actually carry; a bare year sorts to Jan 1. */
export function dateSortKey(when: string): number {
  const iso = when.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return Date.UTC(+iso[1], +iso[2] - 1, +iso[3]) / 86_400_000;

  const dmy = when.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return Date.UTC(+dmy[3], +dmy[2] - 1, +dmy[1]) / 86_400_000;

  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const mon = when.match(/^([A-Z][a-z]{2})\s+(\d{1,2}),\s+(\d{4})$/);
  if (mon) return Date.UTC(+mon[3], months.indexOf(mon[1].toLowerCase()), +mon[2]) / 86_400_000;

  const monYear = when.match(/^([A-Z][a-z]{2})\s+(\d{4})$/);
  if (monYear) return Date.UTC(+monYear[2], months.indexOf(monYear[1].toLowerCase()), 1) / 86_400_000;

  const year = when.match(/^(\d{4})$/);
  if (year) return Date.UTC(+year[1], 0, 1) / 86_400_000;

  return 0;
}

/** The most distinctive word in a heading: longest, minus the stop-ish filler. */
function distinctiveWord(label: string): string {
  const words = label
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^(this|that|these|those|with|from|into|over|under|more|most|than|then|they|their|there|when|what|which|about)$/.test(w));
  if (!words.length) return '';
  return words.sort((a, b) => b.length - a.length)[0];
}

/** Remove a scene-setting lead-in so the step itself leads: "First, the plant…" */
function stripLeadIn(text: string): string {
  return text
    .replace(/^(first(?:ly)?|second(?:ly)?|third(?:ly)?|next|then|afterwards?|finally|lastly|to begin with|in the (?:first|second|third) stage)[,:]?\s*/i, '')
    .replace(/^the\s+(?:first|second|third|next|final)\s+(?:step|stage)\s+(?:is|involves)\s+/i, '');
}

/** Two labels describe the same idea when most of their words are shared. */
function similar(a: string, b: string): boolean {
  const A = new Set(a.toLowerCase().match(/[a-z]{3,}/g) ?? []);
  const B = new Set(b.toLowerCase().match(/[a-z]{3,}/g) ?? []);
  if (!A.size || !B.size) return false;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.min(A.size, B.size) >= 0.6;
}
