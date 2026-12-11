import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/aiEngine', () => ({
  runAstaCompletion: vi.fn(),
}));

import { runAstaCompletion } from '@/lib/aiEngine';
import {
  splitPassages,
  pageAt,
  scorePassages,
  askDocument,
  suggestQuestions,
  extractPageTrailer,
  RELEVANCE_FLOOR,
} from '@/lib/study/askDocument';

const mocked = vi.mocked(runAstaCompletion);

// Every "the model must not be called" assertion below is about the call that
// *this* test makes. Without a reset, a previous test's mock leaks into the
// count and the failure looks like a logic bug in the answer path.
beforeEach(() => {
  mocked.mockReset();
});

/** A two-page document with form-feed page breaks, the way the extractor emits it. */
const DOC = [
  'Photosynthesis is the process by which plants make food from sunlight.',
  'Chlorophyll is the green pigment that absorbs light energy.',
  'The light reactions happen in the thylakoid membrane.',
  '\f',
  'The Calvin cycle fixes carbon dioxide into sugar in the stroma.',
  'RuBisCO is the enzyme that catalyses the first step of carbon fixation.',
  'Most plants on Earth use the C3 pathway.',
].join(' ');

describe('cutting a document into passages', () => {
  it('never splits mid-sentence', () => {
    const passages = splitPassages(DOC, { targetChars: 120 });
    expect(passages.length).toBeGreaterThan(1);
    for (const p of passages) {
      // every passage starts with a capital and ends with a full stop
      expect(p.text.trim()[0]).toMatch(/[A-Z\\u0900-\\u097F]/);
      expect(p.text.trim().slice(-1)).toMatch(/[.!?]/);
    }
  });

  it('carries a fact across the boundary in at least one passage', () => {
    // overlap exists so a claim that straddles a cut still appears whole
    const passages = splitPassages(DOC, { targetChars: 90, overlapSentences: 1 });
    const joined = passages.map((p) => p.text).join(' ');
    expect(joined).toContain('Chlorophyll is the green pigment');
    expect(joined).toContain('RuBisCO is the enzyme');
  });

  it('records the page a passage starts on', () => {
    const passages = splitPassages(DOC, { targetChars: 150 });
    expect(passages[0].page).toBe(1);
    expect(passages.some((p) => p.page === 2)).toBe(true);
  });
});

describe('finding the page for an offset', () => {
  it('counts form feeds, not newlines', () => {
    expect(pageAt(DOC, 0)).toBe(1);
    expect(pageAt(DOC, DOC.indexOf('Calvin'))).toBe(2);
  });
});

describe('ranking passages against a question', () => {
  it('puts the passage that answers it first', () => {
    const ranked = scorePassages(splitPassages(DOC, { targetChars: 150 }), 'What does RuBisCO do?');
    expect(ranked[0].passage.text).toContain('RuBisCO');
  });

  it('uses rarity, so a common word does not decide the ranking', () => {
    // "plants" appears throughout; "RuBisCO" appears once and must dominate
    const ranked = scorePassages(splitPassages(DOC, { targetChars: 150 }), 'plants RuBisCO');
    expect(ranked[0].passage.text).toContain('RuBisCO');
  });

  it('finds no evidence when the question uses no word from the document', () => {
    // score is a ranking number and can be zero; `evidence` is the gate that
    // decides whether a model is even consulted, and it must be false here
    const ranked = scorePassages(splitPassages(DOC), 'quantum entanglement in black holes');
    expect(ranked.every((r) => !r.evidence)).toBe(true);
    expect(ranked.every((r) => r.score <= RELEVANCE_FLOOR)).toBe(true);
  });
});

describe('answering with citations', () => {
  it('asks the model and keeps the pages it names', async () => {
    mocked.mockResolvedValueOnce({ content: 'RuBisCO fixes carbon dioxide.\nPages: 2', provider: 'test' } as never);
    const res = await askDocument({ source: DOC, title: 'Biology', question: 'What does RuBisCO do?' });
    expect(res.usedModel).toBe(true);
    expect(res.answer).toContain('RuBisCO');
    expect(res.citations[0].page).toBe(2);
    // the trailer must not survive into the answer the student reads
    expect(res.answer).not.toMatch(/Pages:/);
  });

  it('sends only the relevant passages, not the whole document', async () => {
    mocked.mockResolvedValueOnce({ content: 'Chlorophyll absorbs light.\nPages: 1', provider: 'test' } as never);
    await askDocument({ source: DOC, title: 'Biology', question: 'What does chlorophyll do?' });
    const prompt = (mocked.mock.calls.at(-1)![0] as { prompt: string }).prompt;
    expect(prompt).toContain('Chlorophyll');
    expect(prompt).not.toContain('RuBisCO');
    // it sends excerpts, not the file: the prompt is the passage plus the rules
    expect(prompt).toContain('EXCERPTS');
    expect(prompt).toContain('ONLY the excerpts');
  });

  it('says the document does not cover it, instead of inventing an answer', async () => {
    const res = await askDocument({ source: DOC, title: 'Biology', question: 'Who won the 1994 world cup?' });
    expect(res.usedModel).toBe(false);
    expect(res.answer).toMatch(/does not appear to cover/i);
    // and the model must not even be called
    expect(mocked).not.toHaveBeenCalled();
  });

  it('falls back to the passage itself when the model fails', async () => {
    mocked.mockRejectedValueOnce(new Error('429 rate limit'));
    const res = await askDocument({ source: DOC, title: 'Biology', question: 'Where do light reactions happen?' });
    expect(res.usedModel).toBe(false);
    expect(res.note).toMatch(/rate-limited/i);
    // the fallback is a real answer, not an error screen
    expect(res.answer).toContain('thylakoid');
    expect(res.citations.length).toBeGreaterThan(0);
  });

  it('never calls the network in offline mode', async () => {
    const res = await askDocument({ source: DOC, title: 'Biology', question: 'What is chlorophyll?', offline: true });
    expect(res.usedModel).toBe(false);
    expect(mocked).not.toHaveBeenCalled();
    expect(res.answer).toContain('Chlorophyll');
  });
});

describe('the page trailer', () => {
  it('reads "p4, p7" and "Pages: 4-7" alike', () => {
    expect(extractPageTrailer('Answer.\nPages: 4, 7').pages).toEqual([4, 7]);
    expect(extractPageTrailer('Answer.\nPages: 4-7').pages).toEqual([4, 7]);
  });

  it('leaves an answer with no trailer untouched', () => {
    const r = extractPageTrailer('Just an answer.');
    expect(r.answer).toBe('Just an answer.');
    expect(r.pages).toEqual([]);
  });
});

describe('suggested questions', () => {
  it('are built from terms that exist, not invented topics', () => {
    const q = suggestQuestions({ title: 'Biology', keyTerms: ['chlorophyll'], concepts: ['the Calvin cycle'] });
    expect(q.some((x) => x.includes('chlorophyll'))).toBe(true);
    expect(q.some((x) => x.includes('Calvin cycle'))).toBe(true);
    expect(q.length).toBeLessThanOrEqual(4);
  });

  it("turns a digest question into a follow-up, never a duplicate of the card", () => {
    // the card already shows the question and toggles its answer; a second copy
    // in the chips reads as a bug even though both work
    const q = suggestQuestions({
      title: 'Biology',
      questions: [{ question: 'Why do plants need light?' }],
      keyTerms: ['chlorophyll'],
    });
    expect(q).not.toContain('Why do plants need light?');
    expect(q[0]).toContain('Why do plants need light');
    expect(q[0]).toMatch(/more simply/i);
  });
});
