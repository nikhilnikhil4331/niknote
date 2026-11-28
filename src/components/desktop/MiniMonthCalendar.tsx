// ============================================================
// NikNote 2.0 — Mini month calendar (rail companion)
//
// Real activity dots (task due / note created / focus session).
// Selecting a date drives the rail's task list and the summary
// line, so calendar, tasks and focus read as one system instead
// of three disconnected cards. The full calendar is one click
// away; this one never pretends to be an event editor.
// ============================================================

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { dayKey } from './MonthCalendar';
import { useTasks, useFocusSessions } from './store';
import type { DNote } from './notes';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const MiniMonthCalendar: React.FC<{
  notes: DNote[];
  /** YYYY-MM-DD currently selected in the rail. */
  selected?: string;
  onSelect?: (key: string) => void;
}> = ({ notes, selected, onSelect }) => {
  const navigate = useNavigate();
  const { tasks } = useTasks();
  const { sessions } = useFocusSessions();
  const today = dayKey(new Date());
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const dots = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const add = (key: string | null, color: string) => {
      if (!key) return;
      const s = map.get(key) ?? new Set<string>();
      s.add(color);
      map.set(key, s);
    };
    for (const t of tasks) add(t.due || null, 'var(--nd-chart-2)');
    for (const n of notes) {
      const k = (n.createdAt || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) add(k, 'var(--nd-chart-3)');
    }
    for (const s of sessions) add((s.startedAt || '').slice(0, 10), 'var(--nd-chart-1)');
    return map;
  }, [tasks, notes, sessions]);

  /** Monday-first grid: an Indian planner convention, stable week width. */
  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7; // Monday = 0
    const start = new Date(year, month, 1 - offset);
    const count = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7;
    return Array.from({ length: count }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursor]);

  const monthText = cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="nk-cal-month">{monthText}</span>
        <div className="flex items-center gap-0.5">
          <button
            className="nd-b nd-b--icon nd-b--xs"
            onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
            title="Previous month"
            aria-label="Previous month"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            className="nd-b nd-b--icon nd-b--xs"
            onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
            title="Next month"
            aria-label="Next month"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center mb-0.5">
        {WEEKDAYS.map((d, i) => (
          <span key={`${d}-${i}`} className="text-[9px] font-bold uppercase" style={{ color: 'var(--nd-text-3)' }}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((date) => {
          const key = dayKey(date);
          const inMonth = date.getMonth() === cursor.getMonth();
          const dayDots = dots.get(key);
          return (
            <button
              key={key}
              className={cn(
                'nd-mini-cal-day',
                !inMonth && 'nd-mc-out',
                key === today && 'nd-mc-today',
                key === selected && key !== today && 'nd-mc-selected',
              )}
              onClick={() => (onSelect ? onSelect(key) : navigate('/calendar'))}
              onDoubleClick={() => navigate('/calendar')}
              title={`${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${onSelect ? ' — show this day' : ' — open calendar'}`}
              aria-pressed={key === selected}
              aria-label={`${date.toLocaleDateString('en-IN', { dateStyle: 'medium' })}${dayDots ? `, ${dayDots.size} activit${dayDots.size === 1 ? 'y' : 'ies'}` : ''}`}
            >
              <span>{date.getDate()}</span>
              <span className="flex gap-[2px] h-[3px] items-center" aria-hidden>
                {dayDots &&
                  [...dayDots].slice(0, 3).map((c) => (
                    <span key={c} className="nd-mc-dot" style={{ background: key === today ? 'currentColor' : c, opacity: key === today ? .8 : 1 }} />
                  ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default MiniMonthCalendar;
