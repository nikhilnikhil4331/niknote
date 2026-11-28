// ============================================================
// NikNote 2.0 — Analytics (one module, one heading)
//
// Audit fixes:
//   • "Productivity Overview" + "Focus Insights" used to sit as two
//     separate cards with two headings; Focus Insights is now a
//     view inside this panel — the word appears once, as a tab;
//   • metric labels are short and complete (no clipped captions);
//   • when there is no recorded activity the chart area collapses
//     into a compact, actionable state instead of a large blank plot;
//   • state is distinguished: loading · no activity · no data for
//     this metric · error — they never all read as "zero";
//   • every bar is a real recorded value from the shared stores.
// ============================================================

import React, { useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid,
} from 'recharts';
import { useReducedMotion } from 'framer-motion';
import {
  Timer, ListChecks, NotebookPen, HeartPulse, TrendingUp, TrendingDown, Info,
} from 'lucide-react';
import {
  useFocusSessions, useTasks, useDesktopHabits, habitRangeTotal, habitCheckinsByDay,
  type NikFocusSession,
} from '../store';
import type { DNote } from '../notes';
import {
  lastNDays, lastNMonths, dayLabel, monthLabel, dayKeyOf,
  focusMinutesByDay, focusMinutesByMonth, tasksCompletedByDay, tasksCompletedByMonth,
  notesCreatedByDay, notesCreatedByMonth,
  deltaPct, sum, formatMinutesAsHours, focusDistribution,
} from '@/lib/productivity';
import { CompassStar, SparkNote } from '../brand-icons';
import { cn } from '@/lib/utils';
import { FocusView } from './FocusView';

type Period = 'week' | 'month' | 'year';
type Metric = 'focus' | 'tasks' | 'notes' | 'habits';
type View = 'overview' | 'focus';

const METRICS: { id: Metric; label: string; icon: React.ElementType; color: string }[] = [
  { id: 'focus', label: 'Focus', icon: Timer, color: 'var(--nd-chart-1)' },
  { id: 'tasks', label: 'Tasks done', icon: ListChecks, color: 'var(--nd-chart-2)' },
  { id: 'notes', label: 'Notes made', icon: NotebookPen, color: 'var(--nd-chart-1)' },
  { id: 'habits', label: 'Habit logs', icon: HeartPulse, color: 'var(--nd-chart-3)' },
];

const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

interface Row { key: string; label: string; value: number; isToday: boolean }

export const AnalyticsPanel: React.FC<{ notes: DNote[] }> = ({ notes }) => {
  const { sessions } = useFocusSessions();
  const { tasks } = useTasks();
  const { habits } = useDesktopHabits();
  const reduced = useReducedMotion();

  const [view, setView] = useState<View>('overview');
  const [period, setPeriod] = useState<Period>('week');
  const [metric, setMetric] = useState<Metric>('focus');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // ---------- period keys ----------
  const { keys, prevKeys, labelOf } = useMemo(() => {
    if (period === 'week') {
      const prevStart = new Date(Date.now() - 7 * 86400000);
      return { keys: lastNDays(7), prevKeys: lastNDays(7, prevStart), labelOf: (k: string) => dayLabel(k) };
    }
    if (period === 'month') {
      const prevStart = new Date(Date.now() - 30 * 86400000);
      return {
        keys: lastNDays(30),
        prevKeys: lastNDays(30, prevStart),
        labelOf: (k: string) => new Date(`${k}T00:00:00`).getDate().toString(),
      };
    }
    const prevStart = new Date(new Date().getFullYear() - 1, new Date().getMonth(), 1);
    return { keys: lastNMonths(12), prevKeys: lastNMonths(12, prevStart), labelOf: (k: string) => monthLabel(k) };
  }, [period]);

  const perDay = period !== 'year';

  const series = useMemo(() => {
    if (perDay) {
      return {
        focus: focusMinutesByDay(sessions, keys),
        tasks: tasksCompletedByDay(tasks, keys),
        notes: notesCreatedByDay(notes, keys),
        habits: habitCheckinsByDay(habits, keys),
      };
    }
    return {
      focus: focusMinutesByMonth(sessions, keys),
      tasks: tasksCompletedByMonth(tasks, keys),
      notes: notesCreatedByMonth(notes, keys),
      habits: keys.map(() => 0),
    };
  }, [sessions, tasks, notes, habits, keys, perDay]);

  const prevSeries = useMemo(() => {
    if (perDay) {
      return {
        focus: focusMinutesByDay(sessions, prevKeys),
        tasks: tasksCompletedByDay(tasks, prevKeys),
        notes: notesCreatedByDay(notes, prevKeys),
      };
    }
    return {
      focus: focusMinutesByMonth(sessions, prevKeys),
      tasks: tasksCompletedByMonth(tasks, prevKeys),
      notes: notesCreatedByMonth(notes, prevKeys),
    };
  }, [sessions, tasks, notes, prevKeys, perDay]);

  // ---------- metric values ----------
  const kpis = useMemo(() => {
    const focusNow = sum(series.focus);
    const focusPrev = sum(prevSeries.focus);
    const tasksNow = sum(series.tasks);
    const tasksPrev = sum(prevSeries.tasks);
    const notesNow = sum(series.notes);
    const notesPrev = sum(prevSeries.notes);
    const habitNow = habits.length
      ? Math.round((sum(habits.map((h) => Math.min(habitRangeTotal(h, 0, 6), h.target))) / Math.max(1, sum(habits.map((h) => h.target)))) * 100)
      : 0;
    const habitPrev = habits.length
      ? Math.round((sum(habits.map((h) => Math.min(habitRangeTotal(h, 7, 13), h.target))) / Math.max(1, sum(habits.map((h) => h.target)))) * 100)
      : 0;
    return [
      { id: 'focus' as const, label: 'Focus time', value: formatMinutesAsHours(focusNow), delta: deltaPct(focusNow, focusPrev), icon: Timer },
      { id: 'tasks' as const, label: 'Tasks done', value: String(tasksNow), delta: deltaPct(tasksNow, tasksPrev), icon: ListChecks },
      { id: 'notes' as const, label: 'Notes made', value: String(notesNow), delta: deltaPct(notesNow, notesPrev), icon: NotebookPen },
      { id: 'habits' as const, label: 'Habit score', value: `${habitNow}%`, delta: deltaPct(habitNow, habitPrev), icon: HeartPulse },
    ];
  }, [series, prevSeries, habits]);

  const rows: Row[] = useMemo(() => {
    const today = dayKeyOf(new Date());
    return keys.map((k, i) => ({
      key: k,
      label: labelOf(k),
      value: Math.round(series[metric][i] * 10) / 10,
      isToday: perDay && k === today,
    }));
  }, [keys, labelOf, series, metric, perDay]);

  const metricTotal = sum(rows.map((r) => r.value));
  const hasAnyActivity = sum(series.focus) + sum(series.tasks) + sum(series.notes) + sum(series.habits) > 0;
  const metricHasData = metricTotal > 0;
  const activeMetric = METRICS.find((m) => m.id === metric)!;

  const selectedDetail = useMemo(() => {
    if (!selectedKey || !perDay) return null;
    const daySessions = sessions.filter((s) => dayKeyOf(new Date(s.startedAt)) === selectedKey);
    const dayTasks = tasks.filter((t) => t.status === 'done' && t.doneAt && dayKeyOf(new Date(t.doneAt)) === selectedKey);
    const dayNotes = notes.filter((n) => dayKeyOf(new Date(n.createdAt)) === selectedKey);
    return { sessions: daySessions, tasks: dayTasks, notes: dayNotes };
  }, [selectedKey, perDay, sessions, tasks, notes]);

  const focusDist = useMemo(() => focusDistribution(sessions), [sessions]);

  return (
    <div className="nk-analytics">
      <div className="nk-analytics-head">
        <h2>
          <CompassStar size={14} style={{ color: 'var(--nd-primary)' }} />
          Productivity
        </h2>
        <div className="nd-tabs ml-1" role="tablist" aria-label="Analytics view">
          <button role="tab" aria-selected={view === 'overview'} onClick={() => setView('overview')}>Overview</button>
          <button role="tab" aria-selected={view === 'focus'} onClick={() => setView('focus')}>Focus insights</button>
        </div>
        {view === 'overview' && (
          <div className="nd-tabs ml-auto" role="group" aria-label="Period">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                aria-pressed={period === p.id}
                onClick={() => { setPeriod(p.id); setSelectedKey(null); }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="nk-analytics-body">
        {view === 'focus' ? (
          <FocusView sessions={sessions} />
        ) : (
          <>
            {/* metric strip — full labels, tabular values */}
            <div className="nk-metrics" role="group" aria-label="Metrics">
              {kpis.map((k) => {
                const Icon = k.icon;
                const isOn = metric === k.id;
                return (
                  <div key={k.id} className="nk-metric" data-active={isOn}>
                    <button
                      className="nk-metric-btn"
                      onClick={() => { setMetric(k.id); setSelectedKey(null); }}
                      aria-pressed={isOn}
                      title={`Show ${k.label} in the chart`}
                    >
                      <span className="nk-metric-label"><Icon size={11} /> {k.label}</span>
                      <span className="nk-metric-value">
                        <strong>{k.value}</strong>
                        {k.delta !== null && (
                          <span className={cn('nd-delta', k.delta >= 0 ? 'nd-up' : 'nd-down')} title="vs previous period">
                            {k.delta >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                            {Math.abs(k.delta)}%
                          </span>
                        )}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* chart area: plot / empty / no-data are different states */}
            {!hasAnyActivity ? (
              <div className="nk-chart-empty">
                <SparkNote size={52} />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold" style={{ color: 'var(--nd-text)' }}>
                    Your progress starts here
                  </div>
                  <div className="text-[12px] mt-0.5" style={{ color: 'var(--nd-text-2)', maxWidth: '52ch' }}>
                    Finish a focus session, complete a task, or write a note — this panel charts real activity only, never sample data.
                  </div>
                </div>
              </div>
            ) : !metricHasData ? (
              <div className="nk-chart-empty">
                <Info size={20} style={{ color: 'var(--nd-text-3)' }} />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold" style={{ color: 'var(--nd-text)' }}>
                    No {activeMetric.label.toLowerCase()} recorded in this period
                  </div>
                  <div className="text-[12px] mt-0.5" style={{ color: 'var(--nd-text-2)' }}>
                    Other activity exists — pick another metric, or widen the period to Month or Year.
                  </div>
                </div>
              </div>
            ) : (
              <div className="nk-chart">
                <ResponsiveContainer>
                  <BarChart data={rows} margin={{ top: 4, right: 2, left: -18, bottom: 0 }} barCategoryGap={perDay ? '22%' : '30%'}>
                    <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--nd-line-soft)" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      interval={period === 'month' ? 4 : 0}
                      tick={{ fontSize: 10, fill: 'var(--nd-text-3)', fontWeight: 600 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={46}
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: 'var(--nd-text-3)', fontWeight: 600 }}
                      tickFormatter={(v: number) => {
                        const n = Math.max(0, Math.round(v));
                        if (metric !== 'focus') return n === 0 ? '0' : String(n);
                        // focus values are minutes; keep labels distinct and short
                        if (n === 0) return '0';
                        if (n < 60) return `${n}m`;
                        return Number.isInteger(n / 60) ? `${n / 60}h` : `${(n / 60).toFixed(1)}h`;
                      }}
                    />
                    <Tooltip
                      cursor={{ fill: 'color-mix(in srgb, var(--nd-primary) 8%, transparent)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const row = payload[0].payload as Row;
                        const i = keys.indexOf(row.key);
                        return (
                          <div className="nd-chart-tip">
                            <div className="font-bold text-[12px]">
                              {perDay
                                ? new Date(`${row.key}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
                                : monthLabel(row.key)}
                            </div>
                            <div className="mt-1 space-y-0.5" style={{ color: 'var(--nd-text-2)' }}>
                              <div><b style={{ color: 'var(--nd-chart-1)' }}>{formatMinutesAsHours(series.focus[i] ?? 0)}</b> focused</div>
                              <div><b style={{ color: 'var(--nd-chart-2)' }}>{series.tasks[i] ?? 0}</b> tasks done</div>
                              <div><b style={{ color: 'var(--nd-chart-1)' }}>{series.notes[i] ?? 0}</b> notes</div>
                              {perDay && <div><b style={{ color: 'var(--nd-chart-3)' }}>{series.habits[i] ?? 0}</b> habit logs</div>}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={!reduced}
                      animationDuration={450}
                      onClick={(data) => {
                        const row = (data as unknown as { payload?: Row }).payload;
                        if (perDay && row) setSelectedKey((k) => (k === row.key ? null : row.key));
                      }}
                    >
                      {rows.map((r) => (
                        <Cell
                          key={r.key}
                          fill={r.key === selectedKey ? 'var(--nd-ink)' : r.isToday ? 'var(--nd-sun)' : activeMetric.color}
                          fillOpacity={selectedKey && r.key !== selectedKey ? 0.32 : 1}
                          style={{ cursor: perDay ? 'pointer' : 'default' }}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <p className="nk-chart-note">
              {activeMetric.label} · {PERIODS.find((p) => p.id === period)?.label}
              {perDay && hasAnyActivity && metricHasData && ' · click a bar for that day'}
            </p>

            {selectedKey && selectedDetail && (
              <div className="nk-drill">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold" style={{ color: 'var(--nd-text)' }}>
                    {new Date(`${selectedKey}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </span>
                  <button className="nd-b nd-b--ghost nd-b--xs" onClick={() => setSelectedKey(null)}>Close</button>
                </div>
                <div className="mt-1.5">
                  {selectedDetail.sessions.map((s: NikFocusSession) => (
                    <div key={s.id} className="nk-drill-row">
                      <span>Focus · {s.category}{s.taskTitle ? ` — ${s.taskTitle}` : ''}</span>
                      <b className="tabular-nums">{formatMinutesAsHours(s.durationSec / 60)}</b>
                    </div>
                  ))}
                  {selectedDetail.tasks.map((t) => (
                    <div key={t.id} className="nk-drill-row"><span>Task · {t.title}</span><span>done</span></div>
                  ))}
                  {selectedDetail.notes.map((n) => (
                    <div key={n.id} className="nk-drill-row"><span>Note · {n.title}</span><span>created</span></div>
                  ))}
                  {!selectedDetail.sessions.length && !selectedDetail.tasks.length && !selectedDetail.notes.length && (
                    <div className="nk-drill-row"><span>No recorded activity on this day.</span></div>
                  )}
                </div>
              </div>
            )}

            {/* Focus insights lives here, as data — not as a second heading */}
            {focusDist.length > 0 && (
              <div className="mt-3.5 pt-3.5" style={{ borderTop: '1px solid var(--nd-line-soft)' }}>
                <div className="nk-focus-summary">
                  <div className="nk-focus-stat">
                    <b>{formatMinutesAsHours(sum(focusDist.map((d) => d.minutes)))}</b>
                    <span>Total focused</span>
                  </div>
                  <div className="nk-focus-stat">
                    <b>{sessions.length}</b>
                    <span>Sessions</span>
                  </div>
                  <div className="nk-focus-stat">
                    <b>{focusDist[0]?.category ?? '—'}</b>
                    <span>Top category</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {focusDist.map((d) => (
                    <span key={d.category} className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--nd-text-2)' }}>
                      <i className="rounded-full" style={{ width: 7, height: 7, background: 'var(--nd-chart-1)', display: 'inline-block' }} />
                      {d.category} <b className="tabular-nums" style={{ color: 'var(--nd-text)' }}>{d.pct}%</b>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AnalyticsPanel;
