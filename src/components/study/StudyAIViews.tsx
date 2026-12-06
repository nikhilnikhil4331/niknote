// ============================================================
// Study Studio — the AI answer, rendered.
//
// The local analyser produced a thesis, seven sentences and a term list, so
// the page only ever had to draw text. The AI layer returns things the old
// views could not hold: a real comparison table, a number series that deserves
// a chart, paraphrased points with headings, and questions with answers.
//
// Everything here is a *reader* of validated data. `parseStudyJson` has
// already dropped anything malformed, so these components assume the shapes
// they are handed and spend their complexity on typography instead.
// ============================================================

import React, { useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { StudyQuestion, StudySeries, StudyTable } from '@/lib/study/aiStudy';

// ---------------------------------------------------------------- the chart --

const W = 560;
const H = 240;
const PAD = { top: 22, right: 20, bottom: 42, left: 48 };

/**
 * A line-or-bar chart for a number series.
 *
 * Which one: if every label is a number — a year, a percentage, a dose, a
 * stage — the series is a continuum and belongs on a line, whatever its length.
 * If the labels are names, the values are discrete things being compared, and
 * bars are the honest form. The old rule ("four or fewer points = bars") put
 * 0% / 1% / 2% / 3% water uptake on bars, which reads as four unrelated
 * measurements instead of one falling curve.
 *
 * The choice is made here rather than by the model, because it is a rendering
 * decision and a model asked to pick a chart type will pick wrong.
 */
export const SeriesChart: React.FC<{ series: StudySeries; className?: string }> = ({ series, className }) => {
  const layout = useMemo(() => {
    const points = series.points;
    const values = points.map((p) => p.value);
    const min = Math.min(0, ...values);
    const max = Math.max(...values);
    const span = max - min || 1;

    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;

    const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - ((v - min) / span) * innerH;

    // Three gridlines: zero, middle, top. More than that is noise at this size.
    const ticks = [min, min + span / 2, max];
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(2)} ${y(p.value).toFixed(2)}`).join(' ');
    // A closed path for the fill under the line.
    const area = `${line} L ${x(points.length - 1).toFixed(2)} ${y(min).toFixed(2)} L ${x(0).toFixed(2)} ${y(min).toFixed(2)} Z`;

    return { points, x, y, ticks, line, area, min };
  }, [series]);

  const { points, x, y, ticks, line, area } = layout;
  // Numeric labels — "1951", "0%", "12 mg", "3.5" — mean a continuum.
  const numericLabels = points.every((p) => /^[-+]?\d+(\.\d+)?\s*[a-zA-Z%°]{0,6}$/.test(p.label.trim()));
  const barMode = !numericLabels;

  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  return (
    <figure className={cn('nn-chart', className)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${series.title}${series.unit ? `, in ${series.unit}` : ''}`}>
        {/* gridlines + their labels */}
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              className="nn-chart-grid"
            />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="nn-chart-tick">
              {Math.round(t * 10) / 10}
            </text>
          </g>
        ))}

        {barMode ? (
          points.map((p, i) => {
            const barW = Math.min(56, ((W - PAD.left - PAD.right) / points.length) * 0.56);
            const startY = y(Math.max(0, p.value));
            const baseY = y(Math.max(0, layout.min));
            return (
              <g key={`${p.label}-${i}`}>
                <rect
                  x={x(i) - barW / 2}
                  y={Math.min(startY, baseY)}
                  width={barW}
                  height={Math.abs(baseY - startY)}
                  rx="6"
                  className="nn-chart-bar"
                />
                <text x={x(i)} y={Math.min(startY, baseY) - 7} textAnchor="middle" className="nn-chart-value">
                  {p.value}
                </text>
                <text x={x(i)} y={H - PAD.bottom + 18} textAnchor="middle" className="nn-chart-label">
                  {p.label}
                </text>
              </g>
            );
          })
        ) : (
          <>
            <path d={area} className="nn-chart-area" />
            <path d={line} className="nn-chart-line" />
            {points.map((p, i) => (
              <g key={`${p.label}-${i}`}>
                <circle cx={x(i)} cy={y(p.value)} r={i === points.length - 1 ? 5.5 : 4} className="nn-chart-dot" />
                {i % labelEvery === 0 && (
                  <text x={x(i)} y={H - PAD.bottom + 18} textAnchor="middle" className="nn-chart-label">
                    {p.label}
                  </text>
                )}
              </g>
            ))}
          </>
        )}

        {series.unit && (
          <text x={W - PAD.right} y={PAD.top - 8} textAnchor="end" className="nn-chart-unit">
            {series.unit}
          </text>
        )}
      </svg>
      <figcaption className="nn-chart-caption">{series.title}</figcaption>
    </figure>
  );
};

// ---------------------------------------------------------------- the table --

/**
 * A comparison or data table.
 *
 * Rendered as a real <table>, because that is what it is — the previous
 * "compare" view was a div grid with role="table" glued on, which reads
 * correctly only if every cell is in the right order.
 */
export const StudyTableView: React.FC<{ table: StudyTable; className?: string }> = ({ table, className }) => (
  <figure className={cn('nn-table-wrap', className)}>
    <div className="nn-table-scroll">
      <table className="nn-table">
        <thead>
          <tr>
            {table.columns.map((c, i) => (
              <th key={`${c}-${i}`} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) =>
                c === 0 ? (
                  // The first column is the row's name, not a value.
                  <th key={c} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={c}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {table.caption && <figcaption className="nn-chart-caption">{table.caption}</figcaption>}
  </figure>
);

// ------------------------------------------------------------ the questions --

const TYPE_LABEL: Record<StudyQuestion['type'], string> = {
  recall: 'Recall',
  understanding: 'Understand',
  application: 'Apply',
};

export interface QuestionListProps {
  questions: StudyQuestion[];
  /** Which question is showing its answer. */
  openIndex: number | null;
  onToggle: (index: number) => void;
  className?: string;
}

/**
 * Flashcards, not a quiz.
 *
 * The question is visible and the answer is behind a deliberate press. That is
 * the difference between a revision aid and a spoiler: a student who wants to
 * think before checking can, and the answer is one click away when they have.
 * It also means the whole set is on one screen, which a step-by-step quiz
 * cannot do.
 */
export const QuestionList: React.FC<QuestionListProps> = ({ questions, openIndex, onToggle, className }) => (
  <ol className={cn('nn-questions', className)}>
    {questions.map((q, i) => {
      const open = openIndex === i;
      return (
        <li key={`${q.question}-${i}`} className={cn('nn-question', open && 'is-open')}>
          <button
            type="button"
            className="nn-question-head"
            onClick={() => onToggle(i)}
            aria-expanded={open}
            aria-controls={`nn-q-answer-${i}`}
          >
            <span className="nn-question-mark" aria-hidden>
              {i + 1}
            </span>
            <span className="nn-question-text">{q.question}</span>
            <span className={cn('nn-question-tag', `is-${q.type}`)}>{TYPE_LABEL[q.type]}</span>
          </button>
          {open && (
            <p className="nn-question-answer" id={`nn-q-answer-${i}`}>
              {q.answer}
            </p>
          )}
        </li>
      );
    })}
  </ol>
);

// --------------------------------------------------------------- the summary --

export interface AiSummaryProps {
  summary: string;
  thesis: string;
  outcomes: string[];
  warnings: string[];
  provider: string;
  note: string;
}

/**
 * The AI digest, at reading size.
 *
 * The local analyser's thesis was one sentence lifted from the document and
 * rendered as a 15px paragraph, which is why the page read as flat: there was
 * no hierarchy to scan. The summary is the thing a student reads first, so it
 * gets the display face and a real measure; the thesis sits above it as the
 * one-line answer, and the outcomes are a checklist rather than prose.
 */
export const AiSummary: React.FC<AiSummaryProps> = ({ summary, thesis, outcomes, warnings, provider, note }) => (
  <div className="nn-ai-summary">
    {thesis && <p className="nn-ai-thesis">{thesis}</p>}
    {summary && <p className="nn-ai-body">{summary}</p>}

    {outcomes.length > 0 && (
      <>
        <h3 className="nn-ai-sub">After this chapter</h3>
        <ul className="nn-ai-outcomes">
          {outcomes.map((o, i) => (
            <li key={`${o}-${i}`}>
              <span className="nn-ai-tick" aria-hidden>
                ✓
              </span>
              {o}
            </li>
          ))}
        </ul>
      </>
    )}

    {warnings.length > 0 && (
      <div className="nn-ai-warnings">
        <h3 className="nn-ai-sub">Where students slip</h3>
        <ul>
          {warnings.map((w, i) => (
            <li key={`${w}-${i}`}>{w}</li>
          ))}
        </ul>
      </div>
    )}

    <p className="nn-ai-credit">
      Written by {provider === 'ai' ? 'NikAI' : `NikAI on ${provider}`}
      {note ? ` · ${note}` : ''}
    </p>
  </div>
);
