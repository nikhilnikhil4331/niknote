// ============================================================
// Study Studio — the AI layer.
//
// WHAT WAS WRONG
//
// `analyse.ts` is 960 lines of sentence scoring, regex and word frequency. It
// is genuinely careful work, and it produces a digest entirely on the device —
// but it is extraction, not comprehension. The reported experience was exactly
// what extraction gives you: a summary built from the document's own sentences,
// key points in the author's wording, and questions assembled from a template.
// Nothing in it can paraphrase, explain in Hinglish, or notice that a page is
// comparing two things and should therefore be a table.
//
// WHAT THIS DOES
//
// One call, one strict JSON contract, on top of the AI gateway the app already
// runs (`runAstaCompletion` -> Groq / Gemini / OpenAI / LARP, whichever is
// live). The local analyser stays as the fallback: a signed-out visitor, a dead
// network or a rate limit still gets a usable study sheet, never an error page.
//
// DESIGN NOTES
//
//   * The prompt asks for a SCHEMA, not for prose. Prose comes back and has to
//     be parsed by eye; a schema can be validated, and a partial answer can be
//     merged field by field.
//   * Model output is never trusted. `parseStudyJson` validates every field,
//     drops what does not fit and reports what survived — a model that returns
//     three of nine fields yields three fields, not a broken screen.
//   * Nothing here renders. This module is pure apart from the one network
//     call, so it is testable without a browser.
// ============================================================

import { runAstaCompletion } from '@/lib/aiEngine';

// ---------------------------------------------------------------- the shapes --

/** One question the student can actually answer from the document. */
export interface StudyQuestion {
  question: string;
  /** A direct, one-line answer — not a restatement of the question. */
  answer: string;
  /** Where in the document the answer lives. 1-based; 0 when unknown. */
  page: number;
  type: 'recall' | 'understanding' | 'application';
}

/** A table the document is really making, flattened into rows and columns. */
export interface StudyTable {
  caption: string;
  columns: string[];
  rows: string[][];
  page: number;
}

/** A number series that deserves a chart rather than a sentence. */
export interface StudySeries {
  title: string;
  unit: string;
  points: { label: string; value: number }[];
  page: number;
}

/** A relationship the author states, which a diagram can show. */
export interface StudyLink {
  from: string;
  to: string;
  /** The verb joining them: "causes", "contains", "precedes", … */
  relation: string;
}

export interface StudyAI {
  /** 3–5 sentences, plain language, exam-focus. Never a copy of the source. */
  summary: string;
  /** One sentence naming what the document is actually about. */
  thesis: string;
  /** Paraphrased, not lifted. Each with the idea it belongs to. */
  keyPoints: { heading: string; explanation: string; page: number }[];
  /** Technical words a student must know, with a definition in their own words. */
  keyTerms: { term: string; definition: string; page: number }[];
  questions: StudyQuestion[];
  tables: StudyTable[];
  series: StudySeries[];
  links: StudyLink[];
  /** What a student should be able to do after this chapter. */
  outcomes: string[];
  /** Plain-language trouble spots. */
  warnings: string[];
  /** "en", "hi" or "hinglish" — what the prose above is actually written in. */
  language: string;
  /** Which provider answered, for the UI to name honestly. */
  provider: string;
}

// -------------------------------------------------------------- the request --

/** How much source text reaches the model. Long PDFs are trimmed, not refused. */
const MAX_SOURCE_CHARS = 24000;

/**
 * Trim a document to fit the prompt without losing its middle.
 *
 * Head-and-tail was the obvious choice and the wrong one: a chapter states its
 * subject in the first page and its conclusion in the last, and cutting only
 * from the end loses the worked examples in between — which is where the
 * tables and numbers live. This keeps the opening, the closing, and evenly
 * spaced slices of what is left.
 */
export function trimSource(text: string, limit = MAX_SOURCE_CHARS): string {
  // Collapse runs of spaces, blank lines, and the space that collapsing
  // leaves at the end of a line — otherwise "word   \n\n\n\nnext" becomes
  // "word \n\nnext" and the trailing space sneaks into the prompt budget.
  const clean = text
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (clean.length <= limit) return clean;

  const headSize = Math.round(limit * 0.45);
  const tailSize = Math.round(limit * 0.2);
  const middleBudget = limit - headSize - tailSize;

  const head = clean.slice(0, headSize);
  const tail = clean.slice(-tailSize);
  const middle = clean.slice(headSize, clean.length - tailSize);

  // Four evenly spaced windows, each with a short overlap so a sentence that
  // straddles a window boundary is still complete in one of them.
  const windows = 4;
  const windowSize = Math.floor(middleBudget / windows);
  const stride = Math.max(1, Math.floor((middle.length - windowSize) / (windows - 1)));
  const slices: string[] = [];
  for (let i = 0; i < windows; i += 1) {
    const start = Math.min(i * stride, Math.max(0, middle.length - windowSize));
    slices.push(middle.slice(start, start + windowSize));
  }

  return [head, ...slices, tail].join('\n\n[…]\n\n');
}

/** The instruction. Written for a model, so: role, task, schema, rules. */
function buildPrompt(params: {
  title: string;
  text: string;
  language: string;
  level: string;
}): string {
  const langRule =
    params.language === 'hinglish'
      ? 'Write ALL prose in natural Hinglish — Hindi words in Roman script mixed with English, the way a good Indian tutor explains. Do not use Devanagari. Example: "Photosynthesis wo process hai jisme plants light se apna khana banate hain."'
      : params.language === 'hi'
        ? 'Write ALL prose in simple, natural Hindi (Devanagari). Technical terms may stay in English in brackets on first use.'
        : 'Write ALL prose in clear, simple English.';

  return `You are an expert study-material author preparing revision notes for a ${params.level} student.

DOCUMENT TITLE: ${params.title}

${langRule}

TASK — read the source below and produce a study sheet. Paraphrase everything: explain the ideas in your own simple words. Never copy a full sentence from the source.

Return ONLY a JSON object, no markdown fences, no commentary, exactly this shape:

{
  "thesis": "one sentence: what this document is really about",
  "summary": "3-5 sentences a student could revise from the night before an exam",
  "keyPoints": [{"heading":"short idea name","explanation":"2-3 sentences explaining the idea simply","page":1}],
  "keyTerms": [{"term":"the word","definition":"a one-line definition in plain language","page":1}],
  "questions": [{"question":"...","answer":"...","page":1,"type":"recall|understanding|application"}],
  "tables": [{"caption":"what this table shows","columns":["A","B"],"rows":[["a1","b1"]],"page":1}],
  "series": [{"title":"what the numbers measure","unit":"%","points":[{"label":"2019","value":12}],"page":1}],
  "links": [{"from":"Cause","to":"Effect","relation":"causes"}],
  "outcomes": ["After this chapter you can ..."],
  "warnings": ["A place students usually get confused, and why"]
}

RULES
- 5 to 8 keyPoints. Each heading is 2-5 words, not a sentence.
- 5 to 10 keyTerms. Terms must be words that actually appear in the source.
- 6 to 10 questions, mixed types. Every answer must be findable in the source.
- tables: ONLY if the source genuinely compares two or more things, or gives a
  grid of data. Otherwise [].
- series: ONLY if the source has a number that changes over ordered labels
  (years, stages, doses). Otherwise [].
- links: 4 to 8 cause/effect or part/whole relationships as short noun phrases.
- outcomes: 3 to 5. warnings: 0 to 4.
- page: the 1-based page the idea came from when the text marks pages as
  "--- page N ---"; otherwise 0.
- If the document is a single chart or too short to summarise, still return the
  object with what you do have. Never return prose instead of JSON.

SOURCE:
${params.text}`;
}

// -------------------------------------------------------------- the parsing --

export interface ParseReport {
  value: StudyAI | null;
  /** Fields the model returned in a usable shape. */
  accepted: string[];
  /** Fields that were missing or the wrong shape. */
  dropped: string[];
}

const asString = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const asPage = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const asStringArray = (v: unknown): string[] => asArray(v).map(asString).filter(Boolean);

/**
 * Pull the JSON object out of whatever the model actually sent.
 *
 * Models wrap JSON in fences, prefix it with "Here is the JSON:", or emit the
 * object and then a trailing apology. The only reliable approach is to find the
 * outermost balanced braces and parse that substring.
 */
export function extractJsonObject(raw: string): string | null {
  const text = raw.replace(/```(?:json)?/gi, '').trim();
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * Validate model output field by field.
 *
 * The contract is defensive on purpose: a model that answers six of ten fields
 * correctly must produce a usable study sheet, not a crash. Anything that is
 * not the right shape is dropped and reported, so the UI can say "the summary
 * came back, the tables did not" instead of silently showing nothing.
 */
export function parseStudyJson(raw: string, provider = 'ai'): ParseReport {
  const json = extractJsonObject(raw);
  if (!json) return { value: null, accepted: [], dropped: ['all'] };

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return { value: null, accepted: [], dropped: ['all'] };
  }

  const accepted: string[] = [];
  const dropped: string[] = [];
  const take = (name: string, ok: boolean) => (ok ? accepted.push(name) : dropped.push(name));

  const thesis = asString(parsed.thesis);
  take('thesis', Boolean(thesis));

  const summary = asString(parsed.summary);
  take('summary', Boolean(summary));

  const keyPoints = asArray(parsed.keyPoints)
    .map((p) => {
      const row = p as Record<string, unknown>;
      return {
        heading: asString(row.heading),
        explanation: asString(row.explanation),
        page: asPage(row.page),
      };
    })
    .filter((p) => p.heading && p.explanation);
  take('keyPoints', keyPoints.length > 0);

  const keyTerms = asArray(parsed.keyTerms)
    .map((p) => {
      const row = p as Record<string, unknown>;
      return { term: asString(row.term), definition: asString(row.definition), page: asPage(row.page) };
    })
    .filter((p) => p.term && p.definition);
  take('keyTerms', keyTerms.length > 0);

  const QUESTIONS: StudyQuestion['type'][] = ['recall', 'understanding', 'application'];
  const questions = asArray(parsed.questions)
    .map((p) => {
      const row = p as Record<string, unknown>;
      const type = asString(row.type).toLowerCase() as StudyQuestion['type'];
      return {
        question: asString(row.question),
        answer: asString(row.answer),
        page: asPage(row.page),
        type: QUESTIONS.includes(type) ? type : 'recall',
      };
    })
    .filter((q) => q.question && q.answer);
  take('questions', questions.length > 0);

  const tables = asArray(parsed.tables)
    .map((p) => {
      const row = p as Record<string, unknown>;
      const columns = asStringArray(row.columns);
      const rows = asArray(row.rows)
        .map((r) => asStringArray(r))
        // A row with the wrong number of cells breaks the grid; pad it instead
        // of dropping an otherwise valid table.
        .map((r) => (r.length < columns.length ? [...r, ...Array(columns.length - r.length).fill('')] : r.slice(0, columns.length)));
      return {
        caption: asString(row.caption),
        columns,
        rows: rows.filter((r) => r.some(Boolean)),
        page: asPage(row.page),
      };
    })
    .filter((t) => t.columns.length >= 2 && t.rows.length > 0);
  take('tables', tables.length > 0);

  const series = asArray(parsed.series)
    .map((p) => {
      const row = p as Record<string, unknown>;
      const points = asArray(row.points)
        .map((pt) => {
          const point = pt as Record<string, unknown>;
          const value = typeof point.value === 'number' ? point.value : Number.parseFloat(String(point.value ?? ''));
          return { label: asString(point.label), value: Number.isFinite(value) ? value : NaN };
        })
        .filter((pt) => pt.label && Number.isFinite(pt.value));
      return { title: asString(row.title), unit: asString(row.unit), points, page: asPage(row.page) };
    })
    .filter((s) => s.title && s.points.length >= 2);
  take('series', series.length > 0);

  const links = asArray(parsed.links)
    .map((p) => {
      const row = p as Record<string, unknown>;
      return { from: asString(row.from), to: asString(row.to), relation: asString(row.relation) || 'relates to' };
    })
    .filter((l) => l.from && l.to);
  take('links', links.length > 0);

  const outcomes = asStringArray(parsed.outcomes);
  take('outcomes', outcomes.length > 0);

  const warnings = asStringArray(parsed.warnings);
  // Warnings genuinely can be empty; that is not a failure.
  take('warnings', true);

  // A digest with no summary AND no points is not a digest.
  const usable = Boolean(summary || keyPoints.length || thesis);
  if (!usable) return { value: null, accepted, dropped };

  return {
    value: {
      summary,
      thesis,
      keyPoints,
      keyTerms,
      questions,
      tables,
      series,
      links,
      outcomes,
      warnings,
      language: asString(parsed.language) || 'en',
      provider,
    },
    accepted,
    dropped,
  };
}

// --------------------------------------------------------------- the request --

export interface StudyAIResult {
  /** null when the model was unreachable or answered unusably. */
  study: StudyAI | null;
  /** True when the caller should fall back to the local analyser. */
  fellBack: boolean;
  /** Human-readable reason, for the page to show quietly. */
  note: string;
}

/**
 * Ask the model for a study sheet.
 *
 * Never throws: every failure path returns `fellBack: true` with a note, and
 * the caller keeps the local analysis it already built. A study page that
 * errors because a language model was busy is worse than a plain one.
 */
export async function generateStudySheet(params: {
  title: string;
  text: string;
  language?: string;
  level?: string;
}): Promise<StudyAIResult> {
  const source = trimSource(params.text);
  if (source.replace(/\s/g, '').length < 200) {
    return { study: null, fellBack: true, note: 'Too little text to summarise with AI.' };
  }

  try {
    const result = await runAstaCompletion({
      prompt: buildPrompt({
        title: params.title,
        text: source,
        language: params.language ?? 'en',
        level: params.level ?? 'school or first-year university',
      }),
      mode: 'notes',
    });

    const raw = result?.content ?? '';
    if (!raw.trim()) {
      return { study: null, fellBack: true, note: 'The AI returned nothing — showing the on-device summary.' };
    }

    const report = parseStudyJson(raw, result.provider || 'ai');
    if (!report.value) {
      return {
        study: null,
        fellBack: true,
        note: 'The AI answer could not be read — showing the on-device summary.',
      };
    }
    if (report.dropped.length) {
      return {
        study: report.value,
        fellBack: false,
        note: `AI summary ready. ${report.dropped.length} section${report.dropped.length === 1 ? '' : 's'} could not be generated (${report.dropped.join(', ')}).`,
      };
    }
    return { study: report.value, fellBack: false, note: '' };
  } catch (error) {
    const message = (error as Error)?.message ?? '';
    const note = /rate|429|quota/i.test(message)
      ? 'AI is rate-limited right now — showing the on-device summary.'
      : 'AI is unreachable — showing the on-device summary.';
    return { study: null, fellBack: true, note };
  }
}
