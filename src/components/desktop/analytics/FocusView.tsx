// ============================================================
// NikNote 2.0 — Focus view (inside the analytics panel)
//
// Uses only completed focus sessions. When there is not enough
// data it says exactly what would unlock each insight instead of
// drawing an empty donut.
// ============================================================

import React, { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { useReducedMotion } from 'framer-motion';
import { Timer, Flame, Gauge } from 'lucide-react';
import { FOCUS_CATEGORIES, type NikFocusSession } from '../store';
import { formatMinutesAsHours, lastNDays, focusDistribution, dayKeyOf } from '@/lib/productivity';
import { SparkNote } from '../brand-icons';
import { cn } from '@/lib/utils';

const PERIODS = [
  { id: '7', label: '7 days', days: 7 },
  { id: '30', label: '30 days', days: 30 },
  { id: 'all', label: 'All time', days: 0 },
] as const;

const SERIES = ['var(--nd-chart-1)', 'var(--nd-chart-2)', 'var(--nd-chart-3)', 'var(--nd-chart-4)', 'var(--nd-chart-5)'];

const colorFor = (cat: string, i: number) =>
  FOCUS_CATEGORIES.find((c) => c.name === cat)?.color ?? SERIES[i % SERIES.length];

export const FocusView: React.FC<{ sessions: NikFocusSession[] }> = ({ sessions }) => {
  const reduced = useReducedMotion();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('7');

  const scoped = useMemo(() => {
    const p = PERIODS.find((x) => x.id === period)!;
    if (p.days === 0) return sessions;
    const allowed = new Set(lastNDays(p.days));
    return sessions.filter((s) => allowed.has(dayKeyOf(new Date(s.startedAt))));
  }, [sessions, period]);

  const dist = useMemo(() => focusDistribution(scoped), [scoped]);
  const totalMin = dist.reduce((a, b) => a + b.minutes, 0);
  const avg = scoped.length ? Math.round(totalMin / scoped.length) : 0;
  const best = [...dist].sort((a, b) => b.minutes - a.minutes)[0];

  /** Longest run of consecutive days with at least one session. */
  const streak = useMemo(() => {
    const days = new Set(scoped.map((s) => dayKeyOf(new Date(s.startedAt))));
    let count = 0;
    const d = new Date();
    if (!days.has(dayKeyOf(d))) d.setDate(d.getDate() - 1);
    while (days.has(dayKeyOf(d))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }, [scoped]);

  return (
    <div>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="nd-eyebrow">Completed sessions</span>
        <div className="nd-tabs ml-auto" role="group" aria-label="Focus period">
          {PERIODS.map((p) => (
            <button key={p.id} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</button>
          ))}
        </div>
      </div>

      {scoped.length === 0 ? (
        <div className="nk-chart-empty">
          <SparkNote size={52} />
          <div className="min-w-0">
            <div className="text-[13px] font-bold" style={{ color: 'var(--nd-text)' }}>No focus sessions yet</div>
            <div className="text-[12px] mt-0.5" style={{ color: 'var(--nd-text-2)', maxWidth: '52ch' }}>
              Start the timer on the right — finished sessions land here with their category, length and daily distribution.
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'minmax(0, 200px) minmax(0, 1fr)' }}>
          <div style={{ position: 'relative', height: 172 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={dist}
                  dataKey="minutes"
                  nameKey="category"
                  innerRadius="66%"
                  outerRadius="94%"
                  paddingAngle={2}
                  strokeWidth={0}
                  startAngle={90}
                  endAngle={-270}
                  isAnimationActive={!reduced}
                  animationDuration={500}
                >
                  {dist.map((d, i) => <Cell key={d.category} fill={colorFor(d.category, i)} />)}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as (typeof dist)[number];
                    return (
                      <div className="nd-chart-tip">
                        <b>{d.category}</b>
                        <div style={{ color: 'var(--nd-text-2)' }}>{formatMinutesAsHours(d.minutes)} · {d.pct}%</div>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 grid place-items-center pointer-events-none" aria-hidden>
              <div className="text-center">
                <div className="text-[9.5px] font-bold uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>Total</div>
                <div className="text-[17px] font-extrabold tabular-nums" style={{ color: 'var(--nd-text)' }}>
                  {formatMinutesAsHours(totalMin)}
                </div>
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <div className="nk-focus-summary">
              <div className="nk-focus-stat">
                <b><Gauge size={12} className="inline mr-1" />{avg}m</b>
                <span>Avg session</span>
              </div>
              <div className="nk-focus-stat">
                <b><Timer size={12} className="inline mr-1" />{scoped.length}</b>
                <span>Sessions</span>
              </div>
              <div className="nk-focus-stat">
                <b><Flame size={12} className="inline mr-1" />{streak}d</b>
                <span>Day streak</span>
              </div>
            </div>
            <ul className="space-y-1">
              {dist.map((d, i) => (
                <li key={d.category} className="flex items-center gap-2 text-[12px]">
                  <span className="rounded-full flex-none" style={{ width: 7, height: 7, background: colorFor(d.category, i) }} />
                  <span className="font-semibold flex-1 truncate" style={{ color: 'var(--nd-text-2)' }}>{d.category}</span>
                  <span className="font-bold tabular-nums" style={{ color: 'var(--nd-text)' }}>{formatMinutesAsHours(d.minutes)}</span>
                  <span className={cn('tabular-nums w-9 text-right')} style={{ color: 'var(--nd-text-3)' }}>{d.pct}%</span>
                </li>
              ))}
            </ul>
            {best && scoped.length < 3 && (
              <p className="text-[10.5px] mt-2" style={{ color: 'var(--nd-text-3)' }}>
                {3 - scoped.length} more session{3 - scoped.length === 1 ? '' : 's'} needed before averages become meaningful.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FocusView;
