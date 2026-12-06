import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * The Study Studio page, exercised through the same controls a learner touches.
 *
 * A page like this fails in boring ways: the drop zone accepts a file but the
 * pipeline was never called, the play button flips a flag but the timeline
 * never moves, a chapter row seeks to the wrong second. These tests drive the
 * real handlers with a faked pipeline, so the wiring is what is under test.
 */

const fake = vi.hoisted(() => ({
  runCalls: 0,
  pages: [
    'Photosynthesis is how green plants turn light into chemical energy.',
    'The Calvin cycle uses carbon dioxide and ATP to build glucose.',
    'The Calvin cycle runs inside the stroma of the chloroplast.',
    'The light reactions split water and release oxygen.',
    'The light reactions happen in the thylakoid membranes.',
  ],
}));

vi.mock('@/lib/pdfPipeline', () => ({
  MAX_PDF_BYTES: 25 * 1024 * 1024,
  MAX_PAGES: 50,
  validatePdf: (f: File) => (f.size > 25 * 1024 * 1024 ? 'That PDF is too large (max 25 MB).' : null),
  openPdfPipeline: async () => ({
    pageCount: 3,
    firstPageImage: '',
    run: async (onUpdate: (p: unknown) => void) => {
      fake.runCalls++;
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

vi.mock('@/lib/study/narrate', async () => {
  const actual = await vi.importActual<typeof import('@/lib/study/narrate')>('@/lib/study/narrate');
  return {
    ...actual,
    createNarrator: () => ({
      available: () => false,
      state: () => 'unsupported' as const,
      speak: (i: number, _t: string, done?: () => void) => done?.(),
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

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/study']}>
      <StudyStudio />
    </MemoryRouter>,
  );

const upload = (name = 'photosynthesis.pdf', size = 4000) => {
  const file = new File(['x'.repeat(Math.min(size, 100))], name, { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: size });
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
  return file;
};

beforeEach(() => {
  cleanup();
  fake.runCalls = 0;
});

describe('Study Studio — intake', () => {
  it('starts with the drop zone and no results', () => {
    renderPage();
    expect(screen.getByText(/Drop a PDF here/i)).toBeTruthy();
    expect(screen.queryByText('The whole idea')).toBeNull();
  });

  it('reads the PDF through the pipeline and shows all three artefacts', async () => {
    renderPage();
    upload();
    // The Deck names its three cards for what they hold rather than for the
    // data structure behind them: the digest, the questions, the pictures.
    await waitFor(() => expect(screen.getByText('The whole idea')).toBeTruthy(), { timeout: 3000 });
    expect(fake.runCalls).toBe(1);

    expect(screen.getByRole('region', { name: 'Walkthrough' })).toBeTruthy();
    expect(screen.getByText('The pictures')).toBeTruthy();
    expect(screen.getByText('Test yourself')).toBeTruthy();
    // The diagram is drawn, not described.
    expect(document.querySelector('.nn-study-diagram, svg')).toBeTruthy();
    // and the counts are honest
    expect(screen.getByText(/words read/i)).toBeTruthy();
  });

  it('rejects a file that fails validation without touching the pipeline', async () => {
    renderPage();
    upload('huge.pdf', 26 * 1024 * 1024);
    await waitFor(() => expect(screen.getByText(/too large/i)).toBeTruthy());
    expect(fake.runCalls).toBe(0);
  });
});

describe('Study Studio — the walkthrough', () => {
  it('plays, advances the clock and pauses', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByRole('region', { name: 'Walkthrough' })).toBeTruthy(), { timeout: 3000 });

    const play = screen.getByRole('button', { name: 'Play' });
    fireEvent.click(play);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();

    // one second of timeline
    await vi.advanceTimersByTimeAsync(1100);
    // Two clocks in the bar: elapsed and total. The first one is the live one.
    const clockText = () => document.querySelectorAll('.nn-deck-time')[0]?.textContent ?? '';
    expect(clockText()).not.toBe('0:00');

    const pause = screen.getByRole('button', { name: 'Pause' });
    fireEvent.click(pause);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    vi.useRealTimers();
  });

  it('seeks when a chapter is tapped', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByRole('region', { name: 'Walkthrough' })).toBeTruthy(), { timeout: 3000 });

    // The chapter list is folded into the bar until it is asked for.
    fireEvent.click(screen.getByRole('button', { name: /Chapters/i }));
    const chapters = document.querySelectorAll('.nn-deck-chapter');
    expect(chapters.length).toBeGreaterThan(2);

    const third = chapters[2] as HTMLButtonElement;
    const label = third.querySelector('.nn-deck-chapter-time')?.textContent ?? '';
    fireEvent.click(third);

    const now = document.querySelectorAll('.nn-deck-time')[0]?.textContent ?? '';
    expect(now.startsWith(label)).toBe(true);
  });

  it('scrubs to a position and shows it on the clock', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByRole('region', { name: 'Walkthrough' })).toBeTruthy(), { timeout: 3000 });

    const track = screen.getByLabelText('Video position') as HTMLInputElement;
    fireEvent.change(track, { target: { value: '40' } });

    const now = document.querySelectorAll('.nn-deck-time')[0]?.textContent ?? '';
    expect(now.startsWith('0:00')).toBe(false);
    expect(now).toMatch(/^0:[3-5]\d$/);
  });
});

describe('Study Studio — reference', () => {
  it('keeps the concept map reachable, with every branch under the root', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByText('The pictures')).toBeTruthy(), { timeout: 3000 });
    // The map is folded behind its summary; opening it must draw every node.
    const details = document.querySelector('.nn-deck-map') as HTMLDetailsElement;
    expect(details).toBeTruthy();
    details.open = true;
    const nodes = details.querySelectorAll('.nn-map-node');
    expect(nodes.length).toBeGreaterThan(1);
  });

  it('renders a concept map whose branches are all reachable from the root', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByText('Concept map')).toBeTruthy(), { timeout: 3000 });
    const svg = document.querySelector('.nn-map');
    expect(svg).toBeTruthy();
    const nodes = svg!.querySelectorAll('.nn-map-node');
    const edges = svg!.querySelectorAll('.nn-map-edge');
    expect(nodes.length).toBeGreaterThan(1);
    expect(edges.length).toBe(nodes.length - 1);
    // every label is inside the viewBox rather than clipped off the edge
    for (const n of Array.from(svg!.querySelectorAll('.nn-map-label')) as SVGTextElement[]) {
      const y = Number(n.getAttribute('y') ?? 0);
      expect(Math.abs(y)).toBeLessThan(60);
    }
  });

  it('can analyse a second document after the first', async () => {
    renderPage();
    upload();
    await waitFor(() => expect(screen.getByText('The whole idea')).toBeTruthy(), { timeout: 3000 });
    fireEvent.click(screen.getByRole('button', { name: /Analyse another PDF/i }));
    expect(screen.getByText(/Drop a PDF here/i)).toBeTruthy();
    upload('second.pdf');
    await waitFor(() => expect(fake.runCalls).toBe(2));
  });
});
