import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { buildChart, buildFrames, type DiagramFrame } from '@/lib/study/diagrams';
import { DiagramView } from '@/components/study/StudyViews';

/** A summary with only what buildChart reads. */
const summary = (points: string[]) =>
  ({
    keyPoints: points.map((text, i) => ({ text, page: i + 1 })),
    // real summaries always carry these; omitting them made the failure look
    // like a chart bug when it was a fixture bug
    concepts: [],
    thesis: '',
    wordCount: 120,
    title: 'A test',
  }) as never;

describe('numbers become a chart, not another picture of nouns', () => {
  it('draws bars when two comparable numbers are stated', () => {
    const frame = buildChart(summary(['42% of students fail the first test.', 'Only 18% finish on time.']));
    expect(frame?.kind).toBe('chart');
    expect(frame?.meta.series).toHaveLength(2);
    // sorted largest first: the eye should meet the biggest bar at the top
    expect(frame!.meta.series![0].value).toBe(42);
    expect(frame!.meta.series![1].value).toBe(18);
  });

  it('refuses a single number, because one bar is a statistic not a chart', () => {
    expect(buildChart(summary(['The budget is 1,200 crore.']))).toBeNull();
  });

  it('never mixes units on one axis', () => {
    // 42% and 1,200 crore cannot share a scale without one of them becoming noise
    const frame = buildChart(summary(['42% of students fail.', '1,200 crore was spent.', '18% finish on time.']));
    expect(frame!.meta.series!.every((s) => s.unit === '%')).toBe(true);
  });

  it('does not chart bare years as quantities', () => {
    // this is the classic meaningless graph: 1998 vs 2011 as bars
    const frame = buildChart(summary(['It began in 1998.', 'It ended in 2011.']));
    expect(frame).toBeNull();
  });

  it('keeps the source sentence as the label, so a bar can be traced back', () => {
    const frame = buildChart(summary(['42% of students fail the first test.', '18% finish on time.']));
    expect(frame!.meta.series![0].label).toMatch(/students/);
  });

  it('bar length is proportional to value, not to rank', () => {
    const frame: DiagramFrame = {
      kind: 'chart',
      label: 'Numbers',
      question: 'How do they compare?',
      nodes: [],
      edges: [],
      meta: { series: [
        { label: 'big', value: 80, unit: '%', page: 1 },
        { label: 'small', value: 20, unit: '%', page: 1 },
      ] },
    };
    const { container } = render(<DiagramView frame={frame} diagram={{ nodes: [], edges: [] } as never} />);
    const bars = Array.from(container.querySelectorAll<HTMLElement>('.nn-chart-bar'));
    expect(bars).toHaveLength(2);
    // 80 is the max so it fills the track; 20 must be a quarter of it
    expect(bars[0].style.width).toBe('100%');
    expect(bars[1].style.width).toBe('25%');
  });

  it('prints the value at the end of each bar', () => {
    const frame: DiagramFrame = {
      kind: 'chart', label: 'Numbers', question: 'q', nodes: [], edges: [],
      meta: { series: [{ label: 'a', value: 42, unit: '%', page: 1 }] },
    };
    const { getByText } = render(<DiagramView frame={frame} diagram={{ nodes: [], edges: [] } as never} />);
    expect(getByText('42%')).toBeTruthy();
  });
});

describe('the chart is part of the walkthrough', () => {
  it('a document with numbers gets a chart frame in buildFrames', () => {
    const s = summary(['42% of students fail the first test.', '18% finish on time.']);
    const frames = buildFrames(s, { nodes: [], edges: [] } as never, []);
    expect(frames.some((f) => f.kind === 'chart')).toBe(true);
  });
});
