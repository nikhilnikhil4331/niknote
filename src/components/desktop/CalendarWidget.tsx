// ============================================================
// Month calendar for the home rail.
//
// Deliberately small: it shows the month, marks the days that have work on
// them, and lets you pick a day to scope the task list beside it. It is not a
// second /calendar page — that page owns week views, drag-to-reschedule and
// the rest.
//
// Keyboard: arrow keys move by day, PageUp/PageDown by month, Home/End to the
// week ends. The grid is a real table-like role so a screen reader reads
// "12, Tuesday, 3 tasks" rather than a wall of numbers.
// ============================================================

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NikTask } from './store';
import { todayKey } from './store';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function key(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Monday-first grid, padded to whole weeks. */
function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;      // Sunday 0 -> 6
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

interface CalendarWidgetProps {
  tasks: NikTask[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

export const CalendarWidget: React.FC<CalendarWidgetProps> = ({
  tasks, selectedDate, onSelectDate,
}) => {
  const today = todayKey();
  const [cursor, setCursor] = useState(() => {
    const d = selectedDate ? new Date(`${selectedDate}T00:00:00`) : new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  // How much work sits on each day, for the dots under the number.
  const load = useMemo(() => {
    const map = new Map<string, { open: number; done: number }>();
    for (const t of tasks) {
      if (!t.due) continue;
      const e = map.get(t.due) ?? { open: 0, done: 0 };
      if (t.status === 'done') e.done += 1;
      else e.open += 1;
      map.set(t.due, e);
    }
    return map;
  }, [tasks]);

  const cells = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);

  const shiftMonth = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const moveBy = (days: number) => {
    const base = selectedDate ? new Date(`${selectedDate}T00:00:00`) : new Date();
    base.setDate(base.getDate() + days);
    const k = key(base.getFullYear(), base.getMonth(), base.getDate());
    onSelectDate(k);
    setCursor({ y: base.getFullYear(), m: base.getMonth() });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
    };
    if (e.key in moves) {
      e.preventDefault();
      moveBy(moves[e.key]);
      return;
    }
    if (e.key === 'PageUp') {
      e.preventDefault();
      shiftMonth(-1);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      shiftMonth(1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveBy(-((new Date(`${selectedDate}T00:00:00`).getDay() + 6) % 7));
    } else if (e.key === 'End') {
      e.preventDefault();
      moveBy(6 - ((new Date(`${selectedDate}T00:00:00`).getDay() + 6) % 7));
    }
  };

  return (
    <section className="nn-cal" aria-label="Calendar">
      <div className="nn-cal-head">
        <h3 className="nn-cal-title">
          {MONTHS[cursor.m]} <span>{cursor.y}</span>
        </h3>
        <div className="nn-cal-nav">
          <button
            type="button"
            className="nn-cal-arrow"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="nn-cal-arrow"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div
        className="nn-cal-grid"
        role="grid"
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={`${MONTHS[cursor.m]} ${cursor.y}`}
      >
        <div className="nn-cal-week" role="row">
          {WEEK.map((d, i) => (
            <span key={`${d}-${i}`} role="columnheader" aria-label={
              ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]
            }>
              {d}
            </span>
          ))}
        </div>

        <div className="nn-cal-days" role="rowgroup">
          {cells.map((day, i) => {
            if (day === null) return <span key={`pad-${i}`} className="nn-cal-pad" aria-hidden />;
            const k = key(cursor.y, cursor.m, day);
            const entry = load.get(k);
            const total = (entry?.open ?? 0) + (entry?.done ?? 0);
            const isToday = k === today;
            const isSelected = k === selectedDate;
            return (
              <button
                key={k}
                type="button"
                className={cn(
                  'nn-cal-day',
                  isToday && 'is-today',
                  isSelected && 'is-selected',
                )}
                onClick={() => onSelectDate(k)}
                aria-pressed={isSelected}
                aria-label={
                  `${day} ${MONTHS[cursor.m]}` +
                  (total ? `, ${total} ${total === 1 ? 'task' : 'tasks'}` : ', no tasks') +
                  (isToday ? ', today' : '')
                }
              >
                <span className="nn-cal-num">{day}</span>
                {total > 0 && (
                  <span className="nn-cal-dots" aria-hidden>
                    {entry!.open > 0 && <i className="is-open" />}
                    {entry!.done > 0 && <i className="is-done" />}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default CalendarWidget;
