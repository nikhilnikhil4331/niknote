import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Study Studio with the model answering.
 *
 * The page has two states that matter and only one of them can be reached
 * without a network: the on-device digest that renders while the model is
 * thinking, and the AI sheet that replaces it. Both are tested here against the
 * real `generateStudySheet`, real parser and real renderers — only the HTTP
 * call at the bottom is faked. That way a change to the prompt contract, the
 * JSON validator or the chart breaks a test instead of a student's screen.
 */

const fake = vi.hoisted(() => ({
  pages: [
    'Osmosis is the movement of water across a semi-permeable membrane.',
    'Water moves from a region of low solute concentration to high solute concentration.',
    'In plant roots, osmosis draws water into the root hair cells.',
    'Turgor pressure is the internal pressure of a plant cell against its wall.',
    'Salt water reverses the gradient and water leaves the root cells.',
  ],
  reply: '',
  calls: 0,
}));

vi.mock('@/lib/pdfPipeline', () => ({
  MAX_PDF_BYTES: 25 * 1024 * 1024,
  MAX_PAGES: 50,
  validatePdf: () => null,
  openPdfPipeline: async () => ({
    pageCount: 3,
    firstPageImage: '',
    run: async (onUpdate: (p: unknown) => void) => {
      onUpdate({ index: 0, kind: 'digital', status: 'done', lines: [] });
      return fake.pages.map((lines, index) => ({ index, kind: 'digital', status: 'done', lines: [lines] }));
    },
    retryPage: async () => ({ index: 0, kind: 'digital', status: 'done', lines: [] }),
  }),
  assemble: (results: { lines: string[] }[]) => results.flatMap((r) => r.lines),
}));

vi.mock('@/lib/paidHandwritingVision', () => ({
  requestPaidHandwritingVision: async () => ({ success: true, lines: [] }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}));

// The one seam: the completion itself.
vi.mock('@/lib/aiEngine', () => ({
  runAstaCompletion: async () => {
    fake.calls++;
    // The real completion returns an AstaResult, not a bare string: the
    // provider name is what the page credits.
    return {
      content: fake.reply,
      thinking: '',
      model: 'test',
      provider:'ai',
      latencyMs: 1,
      followUps: [],
    };
  },
}));

vi.mock('@/lib/study/narrate', async () => {
  const actual = await vi.importActual<typeof import('@/lib/study/narrate')>('@/lib/study/narrate');
  return {
    ...actual,
    createNarrator: () => ({
      available: () => false,
      state: () => 'unsupported' as const,
      speak: (_i: number, _t: string, done?: () => void) => done?.(),
      pause: () => {},
      resume: () => {},
      cancel: () => {},
      refresh: () => {},
      setVoice: () => {},
      setLang: () => {},
    }),
  };
});

import StudyStudio from '@/pages/StudyStudio';

const SHEET = {
  thesis: 'Water follows salt, and a plant root lives on that fact.',
  summary:
    'Osmosis moves water across a semi-permeable membrane toward the saltier side. Root hair cells exploit this to draw water from soil. Turgor keeps the plant upright, and salt water reverses the flow.',
  keyPoints: [
    { heading: 'What osmosis is', explanation: 'Water crosses a membrane to equalise solute concentration.', page: 1 },
    { heading: 'Why roots rely on it', explanation: 'Root hairs sit in dilute soil water, so water enters passively.', page: 3 },
    { heading: 'What salinity does', explanation: 'A saltier outside draws water out and the plant wilts.', page: 5 },
  ],
  keyTerms: [
    { term: 'Semi-permeable', definition: 'Allows water through but blocks most solutes.' },
    { term: 'Turgor pressure', definition: 'The outward push of cell contents on the wall.' },
  ],
  questions: [
    { question: 'What does semi-permeable mean here?', answer: 'Water passes; most solutes do not.', page: 1, type: 'recall' },
    { question: 'Why does watering with salt water wilt a plant?', answer: 'The gradient reverses and water leaves the root.', page: 5, type: 'understanding' },
    { question: 'Predict what happens in distilled water.', answer: 'Water enters faster and turgor rises.', page: 4, type: 'application' },
  ],
  tables: [
    {
      caption: 'Water movement',
      columns: ['Solution', 'Net water direction', 'Plant effect'],
      rows: [
        ['Dilute soil water', 'Into the root', 'Turgid'],
        ['Salty water', 'Out of the root', 'Wilts'],
      ],
    },
  ],
  series: [
    {
      title: 'Water uptake versus soil salinity',
      unit: 'relative units',
      points: [
        { label: '0%', value: 100 },
        { label: '1%', value: 72 },
        { label: '2%', value: 41 },
        { label: '3%', value: 12 },
      ],
    },
  ],
  links: [{ from: 'Osmosis', to: 'Turgor pressure', relation: 'causes' }],
  outcomes: ['Define osmosis in one sentence', 'Predict water movement from a gradient'],
  warnings: ['Diffusion of solutes is not osmosis.'],
  language: 'en',
};

const reply = () => JSON.stringify(SHEET);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/study']}>
      <StudyStudio />
    </MemoryRouter>,
  );

const upload = () => {
  const file = new File(['x'], 'osmosis.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: 4000 });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
};

beforeEach(() => {
  cleanup();
  fake.calls = 0;
  fake.reply = reply();
});
afterEach(() => cleanup());

describe('Study Studio — the AI sheet', () => {
  it('shows the on-device digest first, then the AI sheet when it lands', async () => {
    renderPage();
    upload();

    // The local analyser is synchronous, so its page appears without the model.
    await waitFor(() => expect(screen.getByText('The whole idea')).toBeTruthy());

    // Then the AI version arrives and brings content the local one cannot make.
    await waitFor(() => expect(screen.getAllByText(/Water follows salt/).length).toBeGreaterThan(0));
  });

  it('renders the table the model returned, as a table', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByText('Water movement')).toBeTruthy());

    expect(screen.getByRole('columnheader', { name: 'Net water direction' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Salty water' })).toBeTruthy();
  });

  it('renders the series as a chart with all four points', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByRole('img', { name: /Water uptake versus soil salinity/ })).toBeTruthy());

    // Four dots, one per point — asserted through the DOM the page owns.
    const dots = document.querySelectorAll('.nn-chart-dot');
    expect(dots).toHaveLength(4);
  });

  it('shows questions with answers hidden until asked', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByText('What does semi-permeable mean here?')).toBeTruthy());

    expect(screen.queryByText('Water passes; most solutes do not.')).toBeNull();
    fireEvent.click(screen.getByText('What does semi-permeable mean here?'));
    await waitFor(() => expect(screen.getByText('Water passes; most solutes do not.')).toBeTruthy());
  });

  it('counts the questions it is showing', async () => {
    renderPage();
    upload();
    // The badge beside "Test yourself" carries the count.
    await waitFor(() => expect(document.querySelector('.nn-deck-badge.is-yellow')?.textContent).toBe('3'));
  });

  it('keeps the local digest when the model fails, and says why', async () => {
    fake.reply = '';
    renderPage();
    upload();

    // The page is still complete: the on-device summary and its points.
    await waitFor(() => expect(screen.getByText('The whole idea')).toBeTruthy());
    await waitFor(() => expect(fake.calls).toBe(1));
    // And the local digest is still on screen, not a blank card.
    expect(document.querySelector('.nn-deck-lede')?.textContent?.length).toBeGreaterThan(20);
  });

  it('survives a model that answers in prose instead of JSON', async () => {
    fake.reply = 'Sure! Here is a summary of the chapter about osmosis.';
    renderPage();
    upload();
    await waitFor(() => expect(fake.calls).toBe(1));
    await waitFor(() => expect(document.querySelector('.nn-deck-lede')).not.toBeNull());
    // The model's prose is not rendered as if it were a parsed sheet.
    expect(screen.queryByText(/Here is a summary of the chapter/)).toBeNull();
  });

  it('drops a malformed question instead of rendering an empty row', async () => {
    fake.reply = JSON.stringify({
      ...SHEET,
      questions: [...SHEET.questions, { question: 'Broken', answer: '', page: 'nine', type: 'nonsense' }],
    });
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByText('What does semi-permeable mean here?')).toBeTruthy());
    expect(screen.queryByText('Broken')).toBeNull();
  });
});
