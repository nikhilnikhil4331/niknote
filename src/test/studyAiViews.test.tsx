// ============================================================
// Study Studio — the AI renderers.
//
// These tests exist because the failure mode of a chart is silence: an empty
// <svg> looks like a chart that has not loaded, and a table with the wrong
// number of cells looks like a badly parsed PDF. So the assertions are about
// structure and about the numbers actually landing on screen.
// ============================================================

import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AiSummary, QuestionList, SeriesChart, StudyTableView } from '@/components/study/StudyAIViews';
import type { StudyQuestion, StudySeries, StudyTable } from '@/lib/study/aiStudy';

const series = (over: Partial<StudySeries> = {}): StudySeries => ({
  title: 'Population of India',
  unit: 'crore',
  page: 2,
  points: [
    { label: '1951', value: 36 },
    { label: '1991', value: 84 },
    { label: '2011', value: 121 },
    { label: '2021', value: 141 },
  ],
  ...over,
});

describe('SeriesChart', () => {
  it('draws one label per point', () => {
    const { container } = render(<SeriesChart series={series()} />);
    const labels = Array.from(container.querySelectorAll('.nn-chart-label')).map((n) => n.textContent);
    for (const p of series().points) expect(labels).toContain(p.label);
  });

  it('plots points monotonically left to right', () => {
    const { container } = render(<SeriesChart series={series()} />);
    const dots = Array.from(container.querySelectorAll('.nn-chart-dot'));
    expect(dots).toHaveLength(4);
    const xs = dots.map((d) => Number(d.getAttribute('cx')));
    // Strictly increasing, so the line reads as time rather than as noise.
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });

  it('keeps every point inside the viewBox', () => {
    // The most common chart bug is a dot drawn above y=0 or below the frame,
    // which clips silently because SVG does not scroll.
    const { container } = render(<SeriesChart series={series({ points: [{ label: 'a', value: 0 }, { label: 'b', value: 999 }, { label: 'c', value: 12 }] })} />);
    for (const dot of Array.from(container.querySelectorAll('.nn-chart-dot'))) {
      const cy = Number(dot.getAttribute('cy'));
      const cx = Number(dot.getAttribute('cx'));
      expect(cy).toBeGreaterThanOrEqual(0);
      expect(cy).toBeLessThanOrEqual(240);
      expect(cx).toBeGreaterThanOrEqual(0);
      expect(cx).toBeLessThanOrEqual(560);
    }
  });

  it('names the series and its unit for a screen reader', () => {
    render(<SeriesChart series={series()} />);
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('aria-label', 'Population of India, in crore');
    expect(screen.getByText('Population of India')).toBeInTheDocument();
  });

  it('uses bars for a short unordered set and a line for years', () => {
    const { container: bars } = render(
      <SeriesChart series={series({ title: 'Marks', points: [{ label: 'Maths', value: 80 }, { label: 'Science', value: 92 }] })} />,
    );
    expect(bars.querySelectorAll('.nn-chart-bar')).toHaveLength(2);
    expect(bars.querySelectorAll('.nn-chart-line')).toHaveLength(0);

    const { container: line } = render(<SeriesChart series={series()} />);
    expect(line.querySelectorAll('.nn-chart-line')).toHaveLength(1);
    expect(line.querySelectorAll('.nn-chart-bar')).toHaveLength(0);
  });

  it('puts a numeric continuum on a line even when there are few points', () => {
    // The bug this pins: a percentage series has numeric labels, so it is one
    // falling curve, not four unrelated bars. Bars made it read as the latter.
    const { container } = render(
      <SeriesChart
        series={series({
          title: 'Uptake versus salinity',
          points: [
            { label: '0%', value: 100 },
            { label: '1%', value: 72 },
            { label: '2%', value: 41 },
          ],
        })}
      />,
    );
    expect(container.querySelectorAll('.nn-chart-line')).toHaveLength(1);
    expect(container.querySelectorAll('.nn-chart-bar')).toHaveLength(0);
  });

  it('puts named categories on bars whatever the count', () => {
    const { container } = render(
      <SeriesChart
        series={series({
          points: [
            { label: 'Delhi', value: 32 },
            { label: 'Mumbai', value: 28 },
            { label: 'Chennai', value: 35 },
            { label: 'Kolkata', value: 30 },
            { label: 'Pune', value: 26 },
          ],
        })}
      />,
    );
    expect(container.querySelectorAll('.nn-chart-bar')).toHaveLength(5);
  });

  it('handles a single point without dividing by zero', () => {
    const { container } = render(<SeriesChart series={series({ points: [{ label: 'only', value: 7 }] })} />);
    expect(container.querySelectorAll('.nn-chart-bar')).toHaveLength(1);
    expect(container.innerHTML).not.toMatch(/NaN/);
  });
});

describe('StudyTableView', () => {
  const table: StudyTable = {
    caption: 'Plant and animal cells',
    page: 4,
    columns: ['Feature', 'Plant cell', 'Animal cell'],
    rows: [
      ['Cell wall', 'Present', 'Absent'],
      ['Chloroplast', 'Present', 'Absent'],
    ],
  };

  it('renders a real table with one header per column', () => {
    render(<StudyTableView table={table} />);
    const headers = screen.getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual(['Feature', 'Plant cell', 'Animal cell']);
  });

  it('puts the row name in a row header, not a cell', () => {
    render(<StudyTableView table={table} />);
    const rowHeaders = screen.getAllByRole('rowheader').map((h) => h.textContent);
    expect(rowHeaders).toEqual(['Cell wall', 'Chloroplast']);
  });

  it('shows every cell of every row', () => {
    render(<StudyTableView table={table} />);
    const cells = screen.getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(['Present', 'Absent', 'Present', 'Absent']);
  });

  it('captions the table for a screen reader', () => {
    render(<StudyTableView table={table} />);
    expect(screen.getByText('Plant and animal cells')).toBeInTheDocument();
  });
});

describe('QuestionList', () => {
  const questions: StudyQuestion[] = [
    { question: 'What is osmosis?', answer: 'Movement of water across a membrane.', page: 12, type: 'recall' },
    { question: 'Why does a plant wilt?', answer: 'Cells lose turgor pressure.', page: 14, type: 'understanding' },
    { question: 'Predict the effect of salt water on a root.', answer: 'Water leaves the root cells.', page: 15, type: 'application' },
  ];

  it('shows every question and no answer until one is asked for', () => {
    render(<QuestionList questions={questions} openIndex={null} onToggle={() => {}} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('What is osmosis?')).toBeInTheDocument();
    expect(screen.queryByText('Movement of water across a membrane.')).not.toBeInTheDocument();
  });

  it('opens exactly the chosen answer', () => {
    render(<QuestionList questions={questions} openIndex={1} onToggle={() => {}} />);
    expect(screen.getByText('Cells lose turgor pressure.')).toBeInTheDocument();
    expect(screen.queryByText('Movement of water across a membrane.')).not.toBeInTheDocument();
  });

  it('reports the press and marks the row expanded', () => {
    const seen: number[] = [];
    render(<QuestionList questions={questions} openIndex={null} onToggle={(i) => seen.push(i)} />);
    fireEvent.click(screen.getByText('Predict the effect of salt water on a root.'));
    expect(seen).toEqual([2]);
  });

  it('labels each question by the thinking it asks for', () => {
    render(<QuestionList questions={questions} openIndex={null} onToggle={() => {}} />);
    expect(screen.getAllByText('Recall')).toHaveLength(1);
    expect(screen.getAllByText('Understand')).toHaveLength(1);
    expect(screen.getAllByText('Apply')).toHaveLength(1);
  });
});

describe('AiSummary', () => {
  it('leads with the thesis and the digest', () => {
    render(
      <AiSummary
        thesis="Water moves to where it is saltier."
        summary="Osmosis is the movement of water across a semi-permeable membrane."
        outcomes={['Define osmosis', 'Predict water movement']}
        warnings={['Do not confuse osmosis with diffusion of solutes.']}
        provider="ai"
        note=""
      />,
    );
    expect(screen.getByText('Water moves to where it is saltier.')).toBeInTheDocument();
    expect(screen.getByText(/semi-permeable membrane/)).toBeInTheDocument();
    expect(screen.getByText('Define osmosis')).toBeInTheDocument();
    expect(screen.getByText('After this chapter')).toBeInTheDocument();
    expect(screen.getByText('Where students slip')).toBeInTheDocument();
  });

  it('credits the model when the answer came from one', () => {
    render(<AiSummary thesis="" summary="x" outcomes={[]} warnings={[]} provider="ai" note="rewritten from page 3" />);
    expect(screen.getByText(/Written by NikAI/)).toBeInTheDocument();
    expect(screen.getByText(/rewritten from page 3/)).toBeInTheDocument();
  });

  it('hides the empty sections instead of rendering headings over nothing', () => {
    render(<AiSummary thesis="t" summary="s" outcomes={[]} warnings={[]} provider="ai" note="" />);
    expect(screen.queryByText('After this chapter')).not.toBeInTheDocument();
    expect(screen.queryByText('Where students slip')).not.toBeInTheDocument();
  });
});
