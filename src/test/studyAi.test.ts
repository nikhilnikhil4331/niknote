// ============================================================
// The Study Studio AI layer.
//
// The failure mode that matters is not "the model is wrong" — it is "the model
// answered slightly differently and the page broke". Every test here feeds a
// shape a real provider actually returns: fenced JSON, a chatty prefix, a
// missing field, a row with the wrong number of cells.
// ============================================================

import { describe, expect, it } from 'vitest';
import {
  extractJsonObject,
  parseStudyJson,
  trimSource,
} from '@/lib/study/aiStudy';

const FULL = {
  thesis: 'Photosynthesis turns light into stored chemical energy.',
  summary: 'Plants capture light in chloroplasts and convert it into glucose. Two stages: light reactions and the Calvin cycle.',
  keyPoints: [
    { heading: 'Light capture', explanation: 'Chlorophyll absorbs mostly red and blue light.', page: 1 },
    { heading: 'Calvin cycle', explanation: 'Carbon dioxide is fixed into sugar without needing light directly.', page: 2 },
  ],
  keyTerms: [{ term: 'Chlorophyll', definition: 'The green pigment that absorbs light.', page: 1 }],
  questions: [
    { question: 'Where does the Calvin cycle happen?', answer: 'In the stroma.', page: 2, type: 'recall' },
  ],
  tables: [
    { caption: 'The two stages', columns: ['Stage', 'Needs light?'], rows: [['Light reactions', 'Yes'], ['Calvin cycle', 'No']], page: 1 },
  ],
  series: [{ title: 'Rate vs light intensity', unit: 'mmol', points: [{ label: 'low', value: 2 }, { label: 'high', value: 9 }], page: 2 }],
  links: [{ from: 'Light', to: 'Electron transport', relation: 'drives' }],
  outcomes: ['Explain both stages', 'Predict the effect of light intensity'],
  warnings: ['Students confuse the stroma with the thylakoid.'],
};

describe('trimSource', () => {
  it('leaves a short document untouched', () => {
    const text = 'Short chapter about cells.';
    expect(trimSource(text)).toBe(text);
  });

  it('keeps the opening, the closing and the middle of a long one', () => {
    // A document that names itself in line 1, works an example in the middle
    // and concludes at the end. Head-and-tail trimming lost the example.
    const head = 'CHAPTER ONE: THERMODYNAMICS. ';
    const middle = 'Worked example: 2 mol of gas expands isothermally. ';
    const tail = ' In conclusion, entropy always increases.';
    const filler = 'lorem ipsum dolor sit amet '.repeat(4000);
    const doc = head + filler.slice(0, 20000) + middle + filler + tail;

    const out = trimSource(doc, 6000);
    expect(out.length).toBeLessThan(doc.length);
    expect(out.startsWith('CHAPTER ONE')).toBe(true);
    expect(out.trimEnd().endsWith('entropy always increases.')).toBe(true);
    // The marker tells the model, and a reader, that text was cut.
    expect(out).toContain('[…]');
  });

  it('collapses whitespace that would burn the budget', () => {
    const messy = 'word' + ' '.repeat(50) + '\n\n\n\n' + 'next';
    expect(trimSource(messy)).toBe('word\n\nnext');
  });
});

describe('extractJsonObject', () => {
  it('reads fenced JSON', () => {
    expect(extractJsonObject('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it('ignores a chatty prefix', () => {
    expect(extractJsonObject('Sure! Here is the JSON:\n{"a":1}')).toBe('{"a":1}');
  });

  it('stops at the matching brace, not the last one', () => {
    expect(extractJsonObject('{"a":{"b":1}} trailing {junk')).toBe('{"a":{"b":1}}');
  });

  it('is not fooled by braces inside a string', () => {
    expect(extractJsonObject('{"a":"a } in a string"}')).toBe('{"a":"a } in a string"}');
  });

  it('returns null when there is no object at all', () => {
    expect(extractJsonObject('I cannot help with that.')).toBeNull();
  });
});

describe('parseStudyJson — a complete answer', () => {
  it('accepts every field', () => {
    const report = parseStudyJson(JSON.stringify(FULL), 'groq');
    expect(report.value).toBeTruthy();
    expect(report.dropped).toEqual([]);
    expect(report.value!.provider).toBe('groq');
    expect(report.value!.keyPoints).toHaveLength(2);
    expect(report.value!.questions[0].type).toBe('recall');
    expect(report.value!.tables[0].columns).toEqual(['Stage', 'Needs light?']);
    expect(report.value!.series[0].points).toHaveLength(2);
  });

  it('survives a fenced answer, which is what most providers send', () => {
    const report = parseStudyJson('```json\n' + JSON.stringify(FULL) + '\n```');
    expect(report.value).toBeTruthy();
    expect(report.dropped).toEqual([]);
  });
});

describe('parseStudyJson — a partial answer', () => {
  it('keeps the fields that arrived and names the ones that did not', () => {
    const report = parseStudyJson(
      JSON.stringify({ thesis: 'Only a thesis came back.', summary: 'And a summary.' }),
    );
    expect(report.value).toBeTruthy();
    expect(report.value!.thesis).toBe('Only a thesis came back.');
    expect(report.value!.keyPoints).toEqual([]);
    expect(report.accepted).toContain('thesis');
    expect(report.dropped).toContain('keyPoints');
    expect(report.dropped).toContain('questions');
  });

  it('refuses a digest with nothing in it', () => {
    const report = parseStudyJson(JSON.stringify({ language: 'en' }));
    expect(report.value).toBeNull();
  });

  it('refuses unparseable output rather than throwing', () => {
    expect(() => parseStudyJson('<<<not json>>>')).not.toThrow();
    expect(parseStudyJson('<<<not json>>>').value).toBeNull();
  });

  it('drops individual malformed rows instead of the whole section', () => {
    const report = parseStudyJson(
      JSON.stringify({
        summary: 'Something to keep it usable.',
        keyPoints: [
          { heading: 'Good', explanation: 'This row is fine.', page: 1 },
          { heading: '', explanation: 'No heading.', page: 1 },
          { heading: 'No explanation', explanation: '', page: 1 },
        ],
      }),
    );
    expect(report.value!.keyPoints).toHaveLength(1);
    expect(report.value!.keyPoints[0].heading).toBe('Good');
  });

  it('pads a table row that has too few cells', () => {
    // A ragged row collapses the grid layout; padding keeps the table.
    const report = parseStudyJson(
      JSON.stringify({
        summary: 'keep',
        tables: [{ caption: 'c', columns: ['A', 'B', 'C'], rows: [['a1', 'b1']], page: 1 }],
      }),
    );
    expect(report.value!.tables[0].rows[0]).toEqual(['a1', 'b1', '']);
  });

  it('rejects a table with one column, which is not a table', () => {
    const report = parseStudyJson(
      JSON.stringify({ summary: 'keep', tables: [{ caption: 'c', columns: ['A'], rows: [['x']] }] }),
    );
    expect(report.value!.tables).toEqual([]);
  });

  it('rejects a series with one point, which is not a chart', () => {
    const report = parseStudyJson(
      JSON.stringify({ summary: 'keep', series: [{ title: 't', points: [{ label: 'only', value: 1 }] }] }),
    );
    expect(report.value!.series).toEqual([]);
  });

  it('coerces a numeric page sent as a string, and rejects nonsense', () => {
    const report = parseStudyJson(
      JSON.stringify({
        summary: 'keep',
        keyTerms: [
          { term: 'A', definition: 'd', page: '3' },
          { term: 'B', definition: 'd', page: 'front cover' },
        ],
      }),
    );
    expect(report.value!.keyTerms[0].page).toBe(3);
    expect(report.value!.keyTerms[1].page).toBe(0);
  });

  it('defaults an unknown question type instead of failing the question', () => {
    const report = parseStudyJson(
      JSON.stringify({
        summary: 'keep',
        questions: [{ question: 'q', answer: 'a', type: 'essay' }],
      }),
    );
    expect(report.value!.questions[0].type).toBe('recall');
  });
});
