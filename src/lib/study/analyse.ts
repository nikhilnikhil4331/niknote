// ============================================================
// NikNote Study Studio — the analysis layer.
//
// Takes the text a PDF (or any note) already produced and turns it into the
// three things the user asked for:
//
//   summary   a structured digest: thesis, key points, terms, questions
//   diagram   a concept map derived from the text's own structure
//   scenes    a narrated video script with timestamps and pause points
//
// Everything here is PURE. No network, no model call, no DOM. That is
// deliberate: the analysis is the part that has to be right every time, so it
// is deterministic and unit-tested, and the optional model refinement happens
// above this layer where it can fail without taking the page with it.
// ============================================================

// Type-only: erased at compile, so analyse.ts never imports diagrams.ts at
// runtime. diagrams.ts imports THIS module, and a runtime cycle between the
// two would make whichever loaded second see a half-built module.
import type { DiagramFrame, DiagramKind } from './diagrams';
import { buildFrames } from './diagrams';

export interface KeyPoint {
  /** The sentence, trimmed to something readable in a card. */
  text: string;
  /** Where it came from, so the reader can go back and check. */
  page: number;
  /** Rough importance, used for ordering and for the diagram. */
  score: number;
}

export interface Term {
  term: string;
  /** The sentence the term first appeared in. */
  context: string;
  page: number;
}

export interface Question {
  text: string;
  page: number;
  /** Why this is worth a question — used as the hint in the UI. */
  hint: string;
}

export interface Summary {
  thesis: string;
  keyPoints: KeyPoint[];
  terms: Term[];
  questions: Question[];
  /** Recurring multi-word ideas, used for branches and the glossary. */
  phrases: Phrase[];
  /** Key points grouped under the phrase they share. */
  concepts: Concept[];
  /** Words of source text, so the UI can say how much it read. */
  wordCount: number;
  /** 0-1: how confident the digest is that it captured the document. */
  coverage: number;
}

export interface DiagramNode {
  id: string;
  label: string;
  /** 0 = centre, 1 = primary branch, 2 = leaf. */
  depth: number;
  page: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
}

export interface Diagram {
  title: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface Scene {
  id: string;
  /** Seconds from the start of the video. */
  start: number;
  duration: number;
  title: string;
  /** What is spoken. Rendered as text on screen and by speech synthesis. */
  narration: string;
  /** What is drawn in the frame while this scene plays. */
  visual: 'title' | 'points' | 'diagram' | 'terms' | 'recap';
  /** Bullets shown in the frame, for the points/terms/recap scenes. */
  bullets: string[];
  /**
   * For a diagram scene, which frame to draw.
   *
   * Set at the moment the scene is pushed, because that is the only place both
   * facts exist. The player used to show `frames[0]` for every diagram scene,
   * so a lesson with a flow, a comparison and a timeline drew the same concept
   * map three times.
   */
  frameId?: string;
}

/**
 * A diagram as the video uses it: one frame per diagram, each with the scene
 * that narrates it. The still page shows all of them at once; the video walks
 * them one at a time, which is what turns a poster into a lesson.
 */
export interface VideoFrame {
  id: string;
  // Widened with the DiagramKind rather than re-listed, so adding a kind in
  // diagrams.ts never leaves this copy behind again.
  kind: DiagramKind;
  label: string;
  question: string;
  /** Scene id that explains this frame. */
  sceneId: string;
  /**
   * The drawing itself.
   *
   * It used to live only in `analyse().frames` (the DiagramFrame list) and the
   * player could not reach it while rendering a scene, so it passed the first
   * one every time. Carrying the frame here means the scene and the picture it
   * should show travel together and cannot get out of step.
   */
  diagram: DiagramFrame;
}

export interface VideoScript {
  scenes: Scene[];
  durationSeconds: number;
  /** Moments where the narrator deliberately slows down; the player offers a pause here. */
  pauseAt: number[];
  /** The diagrams this script walks through, in order. */
  frames: VideoFrame[];
}

// ---------------------------------------------------------------- text prep --

const STOP_WORDS = new Set(`
a an the and or but if then than that this these those of in on at to for from by with as is are was were be been being
it its it's we our you your they their he she his her i me my not no nor so such can could should would may might must
will shall do does did done have has had which who whom whose what when where why how all any both each few more most
other some there here about into over under again further once only own same too very just also even still yet because
while during before after above below between through off out up down
`.trim().split(/\s+/));

/** Split into sentences without losing decimals or abbreviations we care about. */
export function sentences(text: string): string[] {
  const normalised = text.replace(/\s+/g, ' ').trim();
  if (!normalised) return [];
  // A sentence ends at . ! ? followed by space + capital, or at the end.
  const parts = normalised.split(/(?<=[.!?])\s+(?=[A-Z"“'(])|(?<=[.!?])$/);
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

/** Content words, lowercased, minus stop words and single letters. */
export function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'’-]{2,}/g) ?? []).filter(
    (w) => !STOP_WORDS.has(w),
  );
}

/** Frequency table, highest first. Ties break alphabetically so output is stable. */
export function wordFrequency(text: string): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const w of contentWords(text)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

// ------------------------------------------------------------------ phrases --

/**
 * Multi-word expressions that recur: "Calvin cycle", "light reactions".
 *
 * This exists because a single word is the wrong unit for a concept. The word
 * "cycle" appears in a list of terms about a different subject; the phrase
 * "Calvin cycle" names the thing the document is about. Branch labels and
 * glossary entries are built from these, so what the reader sees is a concept
 * and not a fragment.
 *
 * A phrase is kept when it recurs, starts and ends on a content word, and does
 * not contain a stop word in its middle. Longer phrases win over the bigram
 * they contain, so "light reactions" is not reported twice.
 */
export interface Phrase {
  text: string;
  /** Lowercase key used for matching. */
  key: string;
  count: number;
  words: number;
}

export function extractPhrases(sentencesIn: string[], minCount = 2): Phrase[] {
  const counts = new Map<string, Phrase>();
  const isStop = (w: string) => {
    const c = w.toLowerCase().replace(/[^a-z0-9-]/g, '');
    return !c || STOP_WORDS.has(c) || /^\d+$/.test(c);
  };

  for (const sentence of sentencesIn) {
    const tokens = sentence.split(/\s+/).filter(Boolean);
    for (let n = 2; n <= 3; n++) {
      for (let i = 0; i + n <= tokens.length; i++) {
        const window = tokens.slice(i, i + n).map((t) => t.replace(/^["“'(]+|[.,;:!?)"]+$/g, ''));
        if (isStop(window[0]) || isStop(window[n - 1])) continue;
        if (window.slice(1, -1).some(isStop)) continue;
        const key = window.map((w) => w.toLowerCase()).join(' ');
        const existing = counts.get(key);
        if (existing) existing.count++;
        else counts.set(key, { text: window.join(' '), key, count: 1, words: n });
      }
    }
  }

  const ranked = [...counts.values()]
    .filter((p) => p.count >= minCount)
    .sort((a, b) => b.count - a.count || b.words - a.words || a.key.localeCompare(b.key));

  // Drop a phrase when a longer phrase that contains it is just as frequent:
  // "reactions" and "light reactions" would otherwise both be listed.
  const kept: Phrase[] = [];
  for (const phrase of ranked) {
    if (kept.some((k) => k.key.includes(phrase.key) && k.count >= phrase.count)) continue;
    kept.push(phrase);
  }
  return kept;
}

/**
 * Punctuation-free lowercase text, used for phrase matching.
 *
 * Matching against the raw sentence failed on "the Calvin cycle:" — the colon
 * stayed attached to the word, the phrase lookup missed, and the diagram fell
 * back to single words ("Calvin" and "Cycle" as two leaves). Stripping first
 * makes the lookup independent of how the sentence happens to end.
 */
function matchKey(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9\-]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
}

/** The phrases a sentence actually mentions, longest first. */
function phrasesIn(sentence: string, phrases: Phrase[]): Phrase[] {
  const padded = matchKey(sentence);
  return phrases
    .filter((p) => padded.includes(` ${p.key.replace(/\s+/g, ' ')} `))
    .sort((a, b) => b.words - a.words || b.count - a.count);
}

/**
 * Group key points under the phrase they share.
 *
 * This is the step that makes the diagram a map instead of a star. Three points
 * that all talk about the Calvin cycle belong on one branch, and a reader can
 * see at a glance that the document has two or three real ideas rather than
 * seven unrelated ones.
 */
export interface Concept {
  phrase: string;
  /** Indexes into the key-point list, in original order. */
  members: number[];
}

export function groupConcepts(points: { text: string }[], phrases: Phrase[]): Concept[] {
  const claimed = new Set<number>();
  const concepts: Concept[] = [];

  for (const phrase of phrases) {
    const members = points
      .map((p, i) => ({ i, hit: phrasesIn(p.text, [phrase]).length > 0 }))
      .filter((x) => x.hit && !claimed.has(x.i))
      .map((x) => x.i);
    if (members.length === 0) continue;
    members.forEach((i) => claimed.add(i));
    concepts.push({ phrase: phrase.text, members });
  }

  // Anything left over is grouped by whatever phrase its own sentence names,
  // and only then becomes a standalone idea.
  //
  // Without this step the leftovers were one point per branch, labelled by
  // their subject, which produced single-word branches ("Photosynthesis",
  // "Chlorophyll") sitting next to proper concepts like "Calvin cycle". A map
  // that mixes two kinds of label is a map the reader has to decode.
  const leftovers = points.map((_, i) => i).filter((i) => !claimed.has(i));
  const buckets = new Map<string, number[]>();
  for (const i of leftovers) {
    const own = phrasesIn(points[i].text, phrases);
    const key = own[0]?.key ?? `__${i}`;
    buckets.set(key, [...(buckets.get(key) ?? []), i]);
  }
  for (const [key, members] of buckets) {
    const phrase = key.startsWith('__') ? '' : phrases.find((p) => p.key === key)?.text ?? '';
    concepts.push({ phrase, members });
  }

  // Biggest ideas first; ties keep document order, so the map is stable.
  return concepts.sort((a, b) => b.members.length - a.members.length || a.members[0] - b.members[0]);
}

// --------------------------------------------------------------- summarising --

/**
 * Page text in, digest out.
 *
 * The scoring is deliberately simple and explainable rather than clever: a
 * sentence matters if it carries document vocabulary (words that recur), if it
 * is not absurdly long, and if it is near the start of its section. A reader
 * can see why a sentence was chosen, which a black-box rank could not offer.
 */
export function summarise(pages: string[], limit = 7): Summary {
  const pageTexts = pages.map((p) => p.trim());
  const joined = pageTexts.join('\n');
  const words = joined.match(/\S+/g) ?? [];
  const freq = new Map(wordFrequency(joined).map(({ word, count }) => [word, count]));
  const topFreq = Math.max(1, ...[...freq.values()]);

  const scored: KeyPoint[] = [];
  pageTexts.forEach((pageText, pageIndex) => {
    sentences(pageText).forEach((s, i) => {
      const words = s.match(/\S+/g) ?? [];
      // Very short sentences are usually headings; very long ones are usually
      // a wall of text the reader skips anyway.
      if (words.length < 5) return;
      if (words.length > 45) return;

      const key = contentWords(s);
      if (key.length === 0) return;

      const density = key.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0) / key.length;
      const normalised = density / topFreq;            // 0..1
      const positionBonus = i === 0 ? 0.18 : i < 3 ? 0.08 : 0;
      const lengthPenalty = words.length > 32 ? 0.1 : 0;
      const score = normalised + positionBonus - lengthPenalty;

      scored.push({ text: trimSentence(s), page: pageIndex + 1, score });
    });
  });

  // Best first, but never two near-identical sentences.
  scored.sort((a, b) => b.score - a.score);
  const keyPoints: KeyPoint[] = [];
  for (const point of scored) {
    if (keyPoints.length >= limit) break;
    const fingerprint = point.text.toLowerCase().slice(0, 60);
    if (keyPoints.some((k) => k.text.toLowerCase().slice(0, 60) === fingerprint)) continue;
    if (keyPoints.some((k) => jaccard(k.text, point.text) > 0.75)) continue;
    keyPoints.push(point);
  }

  // Group the points into real ideas, so the diagram and the questions can
  // talk about "the Calvin cycle" instead of about seven disconnected sentences.
  const allSentences = pageTexts.flatMap((p) => sentences(p));
  const phrases = extractPhrases(allSentences).slice(0, 10);
  const concepts = groupConcepts(keyPoints, phrases);

  // Terms: the recurring vocabulary, each with the sentence it first appeared in.
  //
  // Frequency alone is not the right ranking: the first version took the top
  // eight by count, which filled up with generic words like "light" and "cycle"
  // and pushed out "stroma" even though the document is about it. A term earns
  // its place by recurring AND by appearing in a sentence that was chosen as a
  // key point.
  const keyText = keyPoints.map((k) => k.text.toLowerCase()).join(' ');
  const ranked = wordFrequency(joined)
    .filter(({ count }) => count >= 2)
    .map((entry) => ({
      ...entry,
      // 3x weight for a term the key points actually use
      weight: entry.count * (keyText.includes(entry.word) ? 3 : 1),
    }))
    .sort((a, b) => b.weight - a.weight || a.word.localeCompare(b.word));

  // Twelve, not eight. Eight filled with the first page's vocabulary and
  // pushed a concept that only appears twice ("stroma") off the list, which is
  // exactly the word a reader needs explaining.
  const terms: Term[] = [];
  for (const { word } of ranked) {
    if (terms.length >= 12) break;
    const found = pageTexts.findIndex((p) => p.toLowerCase().includes(word));
    if (found < 0) continue;
    const ctx = sentences(pageTexts[found]).find((s) => s.toLowerCase().includes(word)) ?? '';
    terms.push({ term: word, context: trimSentence(ctx, 160), page: found + 1 });
  }

  // Questions: one per idea, in three different shapes, so the page does not
  // ask "what does X mean" four times. A learner who sees the same template
  // repeated learns nothing from the third one.
  const questions: Question[] = [];
  const shapes = ['define', 'connect', 'apply'] as const;
  const ideas = concepts.slice(0, 4);
  ideas.forEach((idea, i) => {
    const point = keyPoints[idea.members[0]];
    if (!point) return;
    const shape = shapes[i % shapes.length];
    const subject = idea.phrase || subjectOf(point.text);
    if (!subject) return;
    if (shape === 'define') {
      questions.push({
        text: `What is ${article(subject)}${subject}?`,
        page: point.page,
        hint: point.text,
      });
    } else if (shape === 'connect') {
      const other = concepts[(i + 1) % Math.max(1, ideas.length)];
      const otherName = other && other !== idea ? other.phrase || subjectOf(keyPoints[other.members[0]]?.text ?? '') : '';
      questions.push({
        text: otherName
          ? `How does ${subject} relate to ${otherName}?`
          : `How does ${subject} fit into the document's main argument?`,
        page: point.page,
        hint: point.text,
      });
    } else {
      questions.push({
        text: `Where does ${subject} appear in practice, and what would go wrong without it?`,
        page: point.page,
        hint: point.text,
      });
    }
  });
  if (questions.length < 3) {
    const numbers = keyPoints.find((p) => /\d/.test(p.text));
    if (numbers) {
      questions.push({
        text: 'Which numbers in this document would you need to remember, and why?',
        page: numbers.page,
        hint: numbers.text,
      });
    }
  }


  const thesis = pickThesis(keyPoints, joined);

  return {
    thesis,
    keyPoints,
    terms,
    questions,
    phrases,
    concepts,
    wordCount: words.length,
    coverage: words.length === 0 ? 0 : Math.min(1, keyPoints.length / 5),
  };
}

/** Jaccard similarity of two sentences' content words — used to drop near-dupes. */
export function jaccard(a: string, b: string): number {
  const A = new Set(contentWords(a));
  const B = new Set(contentWords(b));
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / (A.size + B.size - shared);
}

// ------------------------------------------------------------ small helpers --

/**
 * The document's own opening claim, cleaned up.
 *
 * Taking the highest-scoring sentence is wrong for a thesis: the top score
 * often lands on a mid-document sentence that happens to repeat a lot of
 * vocabulary, and it can begin with a pronoun ("It runs in two stages"), which
 * is meaningless out of context. So: prefer the first sentence that does not
 * start with a pronoun or a connective, and fall back to the best point.
 */
function pickThesis(points: KeyPoint[], joined: string): string {
  const stubStart = /^(it|this|these|those|they|he|she|there|here|such|but|and|so|then|however|therefore)\b/i;
  // Document order matters more than score here: a thesis is what the document
  // says first. Only when no opening sentence is usable do we fall back to the
  // highest-scoring points.
  const candidates = [
    ...sentences(joined).map((x) => trimSentence(x)),
    ...points.map((p) => p.text),
  ];
  // Walk the points first and only then the raw sentences, so a pronoun-led
  // high scorer ("It runs in two stages") cannot become the thesis.
  const good = candidates.find((c) => {
    const words = c.trim().split(/\s+/);
    return words.length >= 5 && words.length <= 40 && !stubStart.test(c.trim()) && /[a-z]/i.test(c);
  });
  return good ?? candidates[0] ?? 'This document has no readable text.';
}

/**
 * A noun phrase taken up to the first verb: "Chlorophyll is the green pigment
 * that absorbs light" gives "Chlorophyll", "The Calvin cycle uses carbon
 * dioxide" gives "The Calvin cycle".
 *
 * This is the last resort before the full sentence. Truncating a sentence to
 * 26 characters ("Photosynthesis is the…") is worse than a short noun,
 * because it reads like a sentence that was cut off.
 */
function nounPhrase(sentence: string): string {
  const clean = sentence.replace(/^["“'(]/, '').trim();
  const words = clean.split(/\s+/);
  const verbAt = words.findIndex((w, i) => i > 0 && VERBS.test(w));
  const kept = verbAt > 0 ? words.slice(0, verbAt) : words.slice(0, 3);
  const cleaned = kept.map((w) => w.replace(/[.,;:!?]+$/, '')).filter(Boolean);
  // A name does not open with a preposition, an article or a pronoun. "During
  // G1 the cell" and "In metaphase chromosomes" are sentences with their
  // beginnings intact; "G1 checkpoint" and "Metaphase chromosomes" are names.
  // Strip the lead-ins, then strip the articles they were hiding behind.
  const LEADIN = /^(in|during|after|before|at|on|by|for|with|from|when|while|as|if|then|each|every|both|all|the|a|an|this|these|those|its|their|it|they)$/i;
  const PRONOUN = /^(it|they|this|that|these|those|there)$/i;
  for (;;) {
    while (cleaned.length > 1 && LEADIN.test(cleaned[0])) cleaned.shift();
    // An article can sit behind a preposition: "In the chloroplast" leaves
    // "the chloroplast", so the lead-in strip has to run until it stops moving.
    if (cleaned.length > 1 && PRONOUN.test(cleaned[0])) cleaned.shift();
    else break;
  }
  if (cleaned.length < 2) return '';
  // "G1 the cell" — an article that was not first is still not a name.
  return cleaned
    .filter((w, i) => i === 0 || !/^(the|a|an|its|their)$/i.test(w))
    .join(' ')
    .replace(/[.,;:!?]+$/, '');
}

/**
 * The grammatical subject of a sentence, as a short noun phrase.
 *
 * Returns '' rather than a guess when the subject would be a single word.
 * "Photosynthesis is how green plants turn light into energy" gave the branch
 * name "Photosynthesis", which is the document's title and not one of its
 * ideas; "Chlorophyll" was only half of "green pigment". A one-word label is
 * usually a wrong label, so the caller falls back to the whole point instead.
 */
/**
 * The verbs that end a subject.
 *
 * Both `subjectOf` and `nounPhrase` cut a sentence at the same place, so they
 * share one list. They used to carry separate, differently-incomplete copies,
 * and the result was headings like "Metaphase chromosomes line along":
 * `subjectOf` split on the verb, `nounPhrase` did not know it was a verb, and
 * whichever ran first decided whether the title was a name or a truncation.
 */
const VERBS =
  /^(is|are|was|were|has|have|had|can|will|then|uses|use|runs|run|happens|happen|takes|take|make|makes|means|refer|refers|absorbs|stores|converts|convert|power|powers|build|builds|splits|split|raise|raises|increase|increases|come|comes|depends|depend|produces|produce|occurs|occur|divides|divide|grows|grow|carries|carry|lines|line|pulls|pull|reforms|reform|condenses|condense|begins|begin|forms|form|attaches|attach|breaks|break|occupies|occupy|halves|halve|replicates|replicate|verifies|verify|enters|enter|finishes|finish|contains|contain|allows|allow|requires|require|lets|show|shows)g?$/i;

function subjectOf(sentence: string): string {
  // The verb list is what decides where the subject ends, so it has to cover
  // the verbs these documents actually use. Missing one — "line", "pull",
  // "reforms", "condense" — meant the split never fired and the caller got the
  // first four words of the sentence as a chapter title: "Metaphase
  // chromosomes line along". Subject extraction is a heuristic, but a
  // heuristic with a short verb list is just a truncation.
  const head =
    sentence
      .replace(/^["“'(]/, '')
      .split(/[|;:]|\s+(?=\S+\s)/)[0] ?? '';
  // cut at the first word that is one of those verbs
  const headWords = head.split(/\s+/);
  const cut = headWords.findIndex((w, i) => i > 0 && VERBS.test(w.replace(/[.,;:!?]+$/, '')));
  const headOnly = cut > 0 ? headWords.slice(0, cut).join(' ') : head;
  const words = headOnly
    .split(/\s+/)
    .map((w) => w.replace(/[.,;:!?]+$/, ''))
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase().replace(/[^a-z']/g, '')));
  // A pronoun is not a subject: "It is used for growth" would name a chapter
  // after the word "It", which is worse than admitting there is no name.
  if (words.length < 2) return '';
  if (/^(it|this|that|these|those|they|there|we|you)$/i.test(words[0])) return '';
  return words.slice(0, 4).join(' ');
}

/**
 * "photosynthesis" -> no article (uncountable), "brain" -> "the brain",
 * "light reactions" -> no article (plural).
 *
 * Getting this wrong produced "What is the light reactions?", which reads like
 * a translation error. Rather than guess from the last letter, count the words:
 * a plural noun phrase is one whose head noun ends in -s and is not one of the
 * -ss/-is words that are singular.
 */
function article(phrase: string): string {
  const clean = phrase.trim();
  const first = clean.split(/\s+/)[0]?.toLowerCase() ?? '';
  if (!first) return '';
  // A capitalised phrase is a proper noun: no article.
  if (/^[A-Z]/.test(clean) && !/^[A-Z]{2,}$/.test(clean)) return '';
  const head = clean.split(/\s+/).pop()!.toLowerCase();
  const plural = head.endsWith('s') && !/(ss|us|is|ics)$/.test(head);
  const uncountable = /^(photosynthesis|energy|water|light|oxygen|research|information|data|evidence|knowledge)$/.test(first);
  if (plural || uncountable) return '';
  return 'the ';
}

function trimSentence(s: string, max = 220): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : max)}…`;
}

// ------------------------------------------------------------------ diagram --

/**
 * A concept map from the digest.
 *
 * The layout mirrors how the document is actually organised: the thesis at the
 * centre, key points as branches, the terms each point mentions as leaves. It
 * is built from the text rather than drawn as decoration, so a diagram with
 * four branches means the document really has four main ideas.
 */
export function buildDiagram(summary: Summary, title: string): Diagram {
  const nodes: DiagramNode[] = [{ id: 'root', label: title || 'Document', depth: 0, page: 1 }];
  const edges: DiagramEdge[] = [];
  /** Every leaf label already placed, so no concept appears on two branches. */
  const usedLabels = new Set<string>();

  // One branch per idea. When the document has no recurring phrases at all —
  // a short note, a list — every point becomes its own branch, which is the
  // honest shape for that input rather than an invented hierarchy.
  const concepts = summary.concepts.length
    ? summary.concepts
    : summary.keyPoints.map((p, i) => ({ phrase: '', members: [i] }));

  const shown = concepts.slice(0, 6);

  // Reserve every branch label first. Placing a leaf is order-dependent, and
  // doing it in the same pass let branch 2's name become branch 1's child.
  for (const idea of shown) {
    const point = summary.keyPoints[idea.members[0]];
    if (!point) continue;
    const raw = idea.phrase || subjectOf(point.text) || nounPhrase(point.text) || point.text;
    if (!raw) continue;
    usedLabels.add(raw.toLowerCase().trim());
    usedLabels.add(capLabel(raw).toLowerCase().trim());
  }

  shown.forEach((idea, i) => {
    const id = `c${i}`;
    const firstPoint = summary.keyPoints[idea.members[0]];
    if (!firstPoint) return;

    const label = idea.phrase || subjectOf(firstPoint.text) || nounPhrase(firstPoint.text) || firstPoint.text;
    if (!label) return;
    const branchLabelText = capLabel(label);
    nodes.push({ id, label: branchLabelText, depth: 1, page: firstPoint.page });
    edges.push({ from: 'root', to: id });
    // Register the branch itself: without this, a branch's own phrase was
    // re-attached underneath it as a child ("Light reactions" hanging off
    // "Light reactions").
    usedLabels.add(label.toLowerCase().trim());
    usedLabels.add(branchLabelText.toLowerCase().trim());

    // Children are the other things this idea mentions: its own members'
    // distinguishing phrases, then the glossary terms it uses.
    //
    // One label, one node, across the whole map. Before this, "Light" hung off
    // both Photosynthesis and Chlorophyll, and a reader counting the map's
    // vocabulary counted it twice.
    const childLabels = new Set<string>();
    const attach = (text: string, page: number) => {
      const key = text.toLowerCase().trim();
      if (!key || childLabels.has(key) || usedLabels.has(key) || childLabels.size >= 3) return;
      // A single word is a fragment ("Calvin", "Cycle"), not a concept.
      if (key.split(/\s+/).length < 2) return;
      // A leaf that merely repeats its own branch says nothing.
      if (label.toLowerCase().includes(key) || key.includes(label.toLowerCase())) return;
      childLabels.add(key);
      usedLabels.add(key);
      const childId = `n${usedLabels.size}`;
      nodes.push({ id: childId, label: capLabel(text), depth: 2, page });
      edges.push({ from: id, to: childId });
    };

    const memberText = idea.members.map((m) => summary.keyPoints[m]?.text ?? '').join(' ');
    const own = phrasesIn(memberText, summary.phrases).filter((p) => p.key !== label.toLowerCase());
    own.slice(0, 3).forEach((p) => attach(p.text, firstPoint.page));

    // Fall back to single words only when the text gave us no phrases at all.
    // Otherwise "Calvin" and "Cycle" appear as two leaves of one brain, which
    // is the same mistake the phrase extractor exists to prevent.
    if (childLabels.size <= 1) {
      for (const t of summary.terms) {
        if (childLabels.size > 3) break;
        if (!memberText.toLowerCase().includes(t.term)) continue;
        if ([...childLabels].some((c) => c.includes(t.term))) continue;
        attach(t.term, t.page);
      }
    }
  });

  return { title: title || 'Document', nodes, edges };
}

/** Diagram labels stay short enough for a circle; the full sentence is in the point list. */
function capLabel(label: string, max = label.length > 40 ? 26 : 30): string {
  const clean = label.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return capitalize(clean);
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return capitalize(`${cut.slice(0, space > 12 ? space : max)}…`);
}

/** "calvin cycle" -> "Calvin cycle". Only the first word, so names stay readable. */
function titleCase(s: string): string {
  return capitalize(s.trim());
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function branchLabel(sentence: string): string {
  const words = sentence.replace(/^["“'(]/, '').split(/\s+/);
  const kept: string[] = [];
  for (const w of words) {
    if (kept.length >= 4) break;
    if (STOP_WORDS.has(w.toLowerCase().replace(/[^a-z']/g, ''))) continue;
    kept.push(w.replace(/[.,;:]$/, ''));
  }
  const label = kept.join(' ') || words.slice(0, 3).join(' ');
  return label.length > 34 ? `${label.slice(0, 33)}…` : label;
}

// -------------------------------------------------------------------- video --

/**
 * A narrated script with explicit timestamps.
 *
 * The user asked for a video they can PAUSE, and for the places where they are
 * likely to get lost to be pointed out. Both requirements live here:
 *
 *   - every scene has a start and a duration, so the player can seek and pause
 *     precisely rather than "roughly one screen per idea";
 *   - `pauseAt` marks the scenes whose subject is a definition or a number,
 *     which is where a learner usually stops. The player shows a marker there
 *     instead of guessing.
 */
export function buildVideoScript(
  summary: Summary,
  diagram: Diagram,
  title: string,
  framesIn: DiagramFrame[] = [],
  /**
   * `detail` is the difference between a trailer and a lesson.
   *
   * In the default mode the walkthrough is deliberately small — five ideas, at
   * most two sentences each — because it was designed to be a *revision*
   * pass: something you watch the night before and still remember. That is a
   * fine thing to be, but it is not "a video about my PDF". In detail mode
   * every idea the document states gets its own scene, every scene carries all
   * of its sentences, and a scene that names several sub-topics splits into
   * one shot per sub-topic the way a lecturer would walk a syllabus: intro,
   * then each heading in turn, then the diagrams, then the terms, then a
   * recap. The cost is length; the gain is that nothing in the source is left
   * out of the video.
   */
  options: { detail?: boolean } = {},
): VideoScript {
  const detail = options.detail === true;
  // One frame per diagram, with the scene that will explain it. The frame list
  // is what the player steps through, so the video and the still page always
  // agree about which diagrams exist.
  const frames: (VideoFrame & { title: string; bullets: string[] })[] = framesIn.map((f, i) => ({
    ...f,
    id: f.kind + i,
    title: frameTitle(f),
    bullets: frameBullets(f),
    sceneId: '',
    diagram: f,
  }));

  const scenes: Scene[] = [];
  const pauseAt: number[] = [];
  let t = 0;

  const push = (scene: Omit<Scene, 'id' | 'start'>) => {
    const id = `s${scenes.length}`;
    // Round the duration, not the start. Rounding the start left every scene
    // a fraction behind the cursor and the timeline stopped adding up.
    const duration = Math.max(1, Math.round(scene.duration));
    scenes.push({ ...scene, id, start: t, duration });
    t += duration;
  };

  // Opening: what this is and how long it takes.
  const wordCount = summary.wordCount;
  push({
    title: title || 'Document',
    duration: 7,
    // The opening says three things a listener wants before they commit:
    // what this is, how long it takes, and how much there is to hold.
    narration: [
      `This is ${articleFor(title)}${title || 'document'}, walked through in ${detail ? 'full' : 'about'} ${estimateMinutes(wordCount, detail)} minute${estimateMinutes(wordCount, detail) === 1 ? '' : 's'}.`,
      `It covers ${Math.max(1, summary.concepts.length || summary.keyPoints.length)} main idea${Math.max(1, summary.concepts.length || summary.keyPoints.length) === 1 ? '' : 's'}, across ${summary.wordCount} words.`,
      'You can pause at any point, and every diagram in it can be kept in your note.',
    ].join(' '),
    visual: 'title',
    bullets: [],
  });

  // The thesis.
  push({
    title: 'What it is really saying',
    duration: sceneTime(summary.thesis),
    // A thesis is a sentence, not a label. "The central idea:" is a caption; a
    // listener needs the claim to arrive as a claim.
    narration: `Here it is in one sentence. ${summary.thesis} Everything that follows hangs off that.`,
    visual: 'points',
    bullets: [summary.thesis],
  });
  pauseAt.push(scenes[scenes.length - 1].start);

  // The body walks the IDEAS, not every sentence.
  //
  // Two points per scene was arbitrary and it cut ideas in half: "the Calvin
  // cycle" was introduced in one scene and finished in the next. A scene per
  // concept keeps one idea on screen, which is also what makes the pause
  // points land where a learner actually wants to stop.
  const allIdeas = summary.concepts.length
    ? summary.concepts
    : summary.keyPoints.map((_, i) => ({ phrase: '', members: [i] }));
  // Detail mode keeps every idea the digest found; the revision pass keeps the
  // five strongest, because a five-minute recap is the point of that mode.
  const ideas = detail ? allIdeas : allIdeas.slice(0, 5);

  ideas.forEach((idea, i) => {
    const members = idea.members.map((m) => summary.keyPoints[m]).filter(Boolean);
    if (!members.length) return;
    // A chapter needs a name. The phrase the digest grouped under is the best
    // one; failing that the grammatical subject; failing that the leading noun
    // phrase. Only a sentence with no nouns at all falls through to "Idea n".
    const name = idea.phrase || subjectOf(members[0].text) || nounPhrase(members[0].text);

    // An idea can own three long sentences, which would make one scene run for
    // half a minute. Split it into parts of at most two sentences so the frame
    // always changes at a human pace.
    // Revision packs an idea into two-sentence scenes. Detail walks it one
    // sentence at a time, because that is the cadence of a lecture — one claim,
    // said fully, shown fully, then the next. Same material, cut finer, which
    // is exactly what "detail" has to mean when the source is already a digest.
    const step = detail ? 1 : 2;
    for (let start = 0; start < members.length; start += step) {
      const part = members.slice(start, start + step);
      const spoken = part
        .map((m, k) => {
          if (part.length === 1) {
            // Detail continues an idea across several one-sentence scenes, so
            // the second and later parts need a soft link rather than "Also:".
            if (detail) return start === 0 ? m.text : `${continuation(start)} ${m.text}`;
            return start === 0 ? m.text : `Also: ${m.text}`;
          }
          return `${k === 0 ? 'First' : 'Then'}: ${m.text}`;
        })
        .join(' ');
      const isFirstPart = start === 0;
      const suffix = detail
        ? members.length > 1
          ? ` (${start + 1} of ${members.length})`
          : ''
        : members.length > 2
          ? isFirstPart
            ? ' — the setup'
            : ' — continued'
          : '';

      push({
        title: name ? titleCase(name) + suffix : `Idea ${i + 1}`,
        duration: part.reduce((sum, m) => sum + sceneTime(m.text), 3),
        narration: isFirstPart && name ? `${titleCase(name)}. ${spoken}` : spoken,
        visual: 'points',
        bullets: part.map((m) => m.text),
      });

      // A scene that defines something, or carries numbers, is where a learner
      // stops. Mark only those, or every scene is marked and none stands out.
      if (part.some((m) => /\b(is|are|means|refers to)\b/i.test(m.text) || /\d/.test(m.text))) {
        pauseAt.push(scenes[scenes.length - 1].start);
      }
    }
  });

  // The diagrams. One scene each, in the order the lesson builds them:
  // the map, the process, the contrast, the outline, the history.
  //
  // This used to be a single "How it fits together" scene that read the branch
  // labels out loud. Reading labels is not explaining a diagram: the narration
  // now says what the frame SHOWS — that steps come in this order, that one
  // side has these properties and the other side has those, that these events
  // happened in this sequence.
  for (const frame of frames) {
    const spoken = narrateFrame(frame.diagram);
    if (!spoken) continue;
    push({
      title: frame.title,
      duration: Math.max(8, sceneTime(spoken)),
      narration: spoken,
      visual: 'diagram',
      bullets: frame.bullets,
      // Recorded here, where the frame is actually known. Pairing them later
      // by matching titles was fragile and produced an off-by-one that showed
      // the wrong drawing.
      frameId: frame.id,
    });
    // A diagram is a place to stop and look, so every frame gets a pause mark.
    pauseAt.push(scenes[scenes.length - 1].start);
  }

  // Terms worth remembering.
  const terms = detail ? summary.terms : summary.terms.slice(0, 5);
  if (terms.length) {
    push({
      title: 'Words to keep',
      duration: 5 + terms.length * 2.5,
      narration: [
        `${countWord(terms.length)} words carry most of this document.`,
        listOut(terms.map((x) => x.term)),
        terms[0] ? `Take the first one. ${terms[0].term}: it appears in this line — "${trimSentence(terms[0].context, 150)}"` : '',
        'If you can explain these in your own words, you have the document.',
      ].filter(Boolean).join(' '),
      visual: 'terms',
      bullets: terms.map((x) => x.term),
    });
    pauseAt.push(scenes[scenes.length - 1].start);
  }

  // Recap with the questions as self-test.
  const questions = summary.questions.slice(0, detail ? 6 : 3);
  push({
    title: 'Before you go',
    duration: 6 + questions.length * 3,
    narration: questions.length
      ? [
          `Before you go, ${questions.length === 3 ? 'three' : String(questions.length)} questions.`,
          'Try to answer each one out loud before the next sentence; that pause is where learning actually happens.',
          ...questions.map((q, i) => `${i + 1}. ${q.text}`),
        ].join(' ')
      : 'That is the whole document. Go back to any part you want to hear again.',
    visual: 'recap',
    bullets: questions.map((q) => q.text),
  });
  pauseAt.push(scenes[scenes.length - 1].start);

  return {
    scenes,
    durationSeconds: t,
    // Keep the list sorted and unique so the player can binary-search it.
    pauseAt: [...new Set(pauseAt)].sort((a, b) => a - b),
    // Scene ids were unknown while the scenes were being built; the frames are
    // in the same order the scenes were pushed, so pair them by position.
    frames: frames.map((f, i) => ({ ...f, sceneId: scenes.find((sc) => sc.title === f.title && sc.visual === 'diagram')?.id ?? scenes[Math.min(i + 2, scenes.length - 1)]?.id ?? '' })),
  };
}

/** The heading a frame's scene carries. */
function frameTitle(frame: DiagramFrame): string {
  switch (frame.kind) {
    case 'concept': return 'The shape of it';
    case 'flow': return 'Step by step';
    case 'compare': return 'Side by side';
    case 'hierarchy': return 'How it is organised';
    case 'timeline': return 'The sequence';
  }
}

/** What the frame shows, as bullets under the narration. */
function frameBullets(frame: DiagramFrame): string[] {
  if (frame.meta.steps) return frame.meta.steps.map((s) => s.label);
  if (frame.meta.columns) return frame.meta.columns.map((c) => `${c.heading}: ${c.items.length}`);
  if (frame.meta.events) return frame.meta.events.map((e) => `${e.when} — ${e.label}`);
  if (frame.meta.outline) return frame.meta.outline.map((o) => `${'· '.repeat(o.level - 1)}${o.label}`);
  return frame.nodes.filter((n) => n.depth === 1).map((n) => n.label);
}

/**
 * Say what a diagram shows.
 *
 * Each kind is spoken differently because each answers a different question.
 * A process is "first this, then that"; a comparison names both sides and
 * gives an example of each; a timeline reads the dates in order, which is the
 * only way a listener can follow a chronology they cannot see.
 */
function narrateFrame(frame: DiagramFrame): string {
  const { meta } = frame;

  if (frame.kind === 'concept') {
    const branches = frame.nodes.filter((n) => n.depth === 1).map((n) => n.label.toLowerCase());
    if (branches.length < 2) return '';
    return `Here is the shape of it. The document has ${branches.length} main ideas: ${listOut(branches)}. Each one hangs off the centre, and everything on the page belongs to one of them.`;
  }

  if (frame.kind === 'flow' && meta.steps && meta.steps.length >= 2) {
    const steps = meta.steps;
    const spoken = steps
      .map((step, i) => (i === 0 ? `It starts when ${lower(step.label)}` : i === steps.length - 1 ? `and it ends with ${lower(step.label)}` : `then ${lower(step.label)}`))
      .join('; ');
    return `In order. ${spoken}. Each step depends on the one before it, so if you lose the thread, come back to this frame and follow the arrows.`;
  }

  if (frame.kind === 'compare' && meta.columns && meta.columns.length === 2) {
    const [left, right] = meta.columns;
    const say = (c: { heading: string; items: string[] }) =>
      c.items.length ? `${c.heading}: ${c.items.slice(0, 2).map(lower).join('; ')}` : `${c.heading}: nothing stated directly`;
    return `Two things side by side, and the difference is the point. ${say(left)}. ${say(right)}. Hold them against each other and the document's argument becomes visible.`;
  }

  if (frame.kind === 'timeline' && meta.events && meta.events.length >= 2) {
    const events = meta.events;
    const spoken = events.map((e) => `in ${e.when}, ${lower(e.label)}`).join('; ');
    return `In sequence. ${spoken}. The order carries meaning here: a later event often only makes sense because of the one before it.`;
  }

  if (frame.kind === 'chart' && meta.series && meta.series.length >= 2) {
    // Speak the comparison, not the list. "Forty-two percent, then thirty,
    // then eighteen" is a recital; naming which is bigger and by how much is
    // the reading of the chart that the frame exists to support.
    const series = meta.series;
    const top = series[0];
    const rest = series.slice(1);
    const say = (s2: { value: number; unit: string }) =>
      s2.unit === '%' ? `${s2.value} percent` : `${s2.value} ${s2.unit}`;
    const others = listOut(rest.map((s2) => say(s2)));
    return `Look at the size of these, because the sizes are the argument. ${top.label} is the largest at ${say(top)}; then it falls to ${others}. The bars are drawn from zero, so the difference you see is the difference in the numbers, not a trick of the axis.`;
  }

  if (frame.kind === 'hierarchy' && meta.outline) {
    const tops = meta.outline.filter((o) => o.level === 1).map((o) => o.label.toLowerCase());
    if (tops.length < 2) return '';
    return `How it is organised. There are ${tops.length} top-level parts: ${listOut(tops)}. Everything else sits underneath one of them, so this is the page's own table of contents.`;
  }

  return '';
}

/** "a document" / "the chapter" — the article the opening needs. */
function articleFor(title: string): string {
  if (!title) return 'a ';
  // A capitalised multi-word title is a name: no article.
  if (/^[A-Z]/.test(title) && title.trim().includes(' ')) return 'your ';
  const first = title.trim().split(/\s+/)[0].toLowerCase();
  if (/^(chapter|chapter|part|section|unit|lesson|module)\b/.test(first)) return 'the ';
  return 'a ';
}

/** "a, b and c" — the way a person says a list out loud. */
function listOut(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Lowercase the first letter, unless it is a name the text capitalised. */
/**
 * Small counts, spoken.
 *
 * "5 words carry most of this document" is what a screen reader says; "five
 * words" is what a person says. Only the small numbers are worth a lookup —
 * above twelve the numeral reads correctly out loud anyway.
 */
function countWord(n: number): string {
  const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  return words[n] ?? String(n);
}

/**
 * The connective that opens the nth scene of a multi-scene idea.
 *
 * A lecture does not restart at every sentence — it says "and then", "from
 * there", "on top of that". Cycling a fixed list by index keeps the walkthrough
 * deterministic (the same PDF always produces the same script, which the tests
 * assert) while avoiding the machine cadence of using one word everywhere.
 */
function continuation(index: number): string {
  const links = [
    'Building on that:',
    'From there:',
    'The next piece:',
    'And on top of that:',
    'Carrying it further:',
    'Then there is this:',
  ];
  return links[(index - 1) % links.length];
}

function lower(s: string): string {
  if (/^[A-Z][a-z]+$/.test(s.split(/\s+/)[0] ?? '') && s.split(/\s+/).length === 1) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/** Reading time for a scene: about 150 spoken words a minute, floored at 4s. */
function sceneTime(text: string): number {
  const words = (text.match(/\S+/g) ?? []).length;
  return Math.max(4, Math.min(18, Math.round((words / 150) * 60) + 2));
}

function estimateMinutes(words: number, detail = false): number {
  // Speaking rate, then a correction for the non-narration time in a script:
  // the openings, the diagrams and the recap all carry pauses that a words/rate
  // division does not see. Detail mode additionally keeps sentences the
  // revision pass drops, so the same document runs long.
  const spoken = words / 150;
  return Math.max(1, Math.round(spoken * (detail ? 1.8 : 1) + (detail ? 2 : 1)));
}

/**
 * One call for the UI, so the page never assembles the parts itself.
 *
 * `diagram` stays the concept map, because that is what the Studio's document
 * view draws behind the text and what every existing caller expects. `frames`
 * is the fuller set — map, process, comparison, outline, timeline — and is what
 * the diagram gallery and the video walk through.
 */
export function analyse(pages: string[], title: string, options: { detail?: boolean } = {}) {
  // The digest has always been capped at seven sentences, which is right for a
  // revision sheet and is the real reason the "video" felt like a summary: the
  // script could not be deeper than the material it was handed. Detail mode
  // raises the cap so every scored sentence the document contains is available
  // to the walkthrough. The scoring, de-duplication and idea grouping are
  // unchanged — this is more of the same sentences, not a different selection.
  const summary = summarise(pages, options.detail ? 40 : 7);
  const diagram = buildDiagram(summary, title);
  const frames = buildFrames(summary, diagram, pages);
  const script = buildVideoScript(summary, diagram, title, frames, { detail: options.detail });
  return { summary, diagram, frames, script, detail: options.detail === true };
}
