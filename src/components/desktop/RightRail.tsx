// ============================================================
// NikNote 2.0 — Right rail: "Today"
//
// The rail is the daily companion: Focus timer, Today's tasks,
// Habits, Calendar. All four read the same shared stores, and the
// timer widget is a normal flow box — the clipping in the old
// layout came from a fixed-height card wrapping a fixed-size dial,
// which is gone.
//
// Daily connection: clicking "focus" on a task links it to the
// timer; logging a habit writes today's real entry; selecting a
// calendar date filters the task list for that date (same data the
// Tasks page and Calendar use).
// ============================================================

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check, Plus, Play, Timer, ListChecks, HeartPulse, CalendarDays, ChevronRight, Sparkles,
} from 'lucide-react';
import { FocusTimerPanel } from './focus/FocusTimerPanel';
import { CalendarWidget } from './CalendarWidget';
import { MiniMonthCalendar } from './MiniMonthCalendar';
import {
  useTasks, useDesktopHabits, useLinkedTask, habitWeekTotal, todayKey,
  TASK_TAGS, type NikTask,
} from './store';
import type { DNote } from './notes';
import { SparkNote } from './brand-icons';
import { cn } from '@/lib/utils';

const tagColor = (name?: string) => TASK_TAGS.find((t) => t.name === name)?.color ?? 'var(--nd-text-3)';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const RightRail: React.FC<{ notes: DNote[] }> = ({ notes }) => {
  const navigate = useNavigate();
  const { tasks, addTask, toggleDone } = useTasks();
  const { habits, logToday, toggleDay } = useDesktopHabits();
  const { taskId: linkedTaskId, setTaskId: setLinkedTask } = useLinkedTask();
  const [newTask, setNewTask] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey());

  const today = todayKey();
  const isToday = selectedDate === today;

  const railTasks = useMemo(() => {
    const scoped = tasks.filter((t) => (isToday ? t.due === today || !t.due : t.due === selectedDate));
    const open = scoped.filter((t) => t.status !== 'done');
    const done = scoped.filter((t) => t.status === 'done');
    return [...open, ...done].slice(0, 5);
  }, [tasks, today, selectedDate, isToday]);

  const openCount = tasks.filter((t) => t.status !== 'done').length;

  const submitTask = () => {
    const title = newTask.trim();
    if (!title) return;
    addTask(title, 'todo', selectedDate);
    setNewTask('');
    setAdding(false);
  };

  const startFocusFor = (t: NikTask) => {
    setLinkedTask(t.id);
    document.getElementById('nk-timer-widget')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  /** Last seven day keys, oldest first, for the habit week strip. */
  const lastSeven = useMemo(() => {
    const out: { key: string; letter: string; future: boolean }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      out.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
        letter: DAY_LETTERS[d.getDay()],
        future: false,
      });
    }
    return out;
  }, []);

  return (
    <>
      {/* ---------- Focus timer ---------- */}
      <section className="nd-widget nk-timer nk-timer-widget" id="nk-timer-widget" aria-label="Focus timer">
        <div className="nd-widget-head">
          <h3 className="nd-widget-title">
            <Timer size={14} /> Focus timer
          </h3>
          <button className="nd-b nd-b--ghost nd-b--xs ml-auto" onClick={() => navigate('/focus')}>
            Full view <ChevronRight size={11} />
          </button>
        </div>
        <FocusTimerPanel tasks={tasks} compact />
      </section>

      {/* ---------- Month calendar ----------
          Scopes the task list below it. Picking a date here is the same
          selectedDate the rail already filters by, so there is one source of
          truth for "which day am I looking at". */}
      <CalendarWidget
        tasks={tasks}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />

      {/* ---------- Today's tasks ---------- */}
      <section className="nd-widget" aria-label="Tasks">
        <div className="nd-widget-head">
          <h3 className="nd-widget-title">
            <ListChecks size={14} /> {isToday ? 'Today’s tasks' : 'Tasks for this day'}
          </h3>
          <div className="ml-auto flex items-center gap-1">
            <button
              className="nd-b nd-b--ghost nd-b--xs"
              onClick={() => setAdding((v) => !v)}
              aria-expanded={adding}
            >
              <Plus size={11} /> Add
            </button>
            <button className="nd-b nd-b--icon nd-b--xs" onClick={() => navigate('/tasks')} title="Open task board" aria-label="Open task board">
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        {adding && (
          <div className="nk-quickadd">
            <input
              className="nd-field"
              placeholder="Task…"
              value={newTask}
              autoFocus
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitTask(); if (e.key === 'Escape') setAdding(false); }}
              aria-label="New task title"
            />
            <button className="nd-b nd-b--primary nd-b--sm" onClick={submitTask}>Add</button>
          </div>
        )}

        {railTasks.length === 0 ? (
          <div className="flex items-center gap-2.5 py-1.5">
            <SparkNote size={34} className="flex-none" />
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--nd-text)' }}>
                {isToday ? 'Nothing scheduled for today' : 'Nothing scheduled for this day'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--nd-text-3)' }}>
                Add a task to plan your next step.
              </div>
            </div>
          </div>
        ) : (
          <div>
            {railTasks.map((t) => {
              const done = t.status === 'done';
              const linked = linkedTaskId === t.id;
              return (
                <div key={t.id} className={cn('nk-task', done && 'is-done')}>
                  <button
                    className={cn('nd-check', done && 'nd-done')}
                    onClick={() => toggleDone(t)}
                    title={done ? 'Reopen task' : 'Mark done'}
                    aria-label={done ? `Reopen ${t.title}` : `Complete ${t.title}`}
                    aria-pressed={done}
                  >
                    <Check size={11} strokeWidth={3.2} />
                  </button>
                  <div className="nk-task-body">
                    <span className="nk-task-title">{t.title}</span>
                    <span className="nk-task-meta">
                      {t.tag && (
                        <span className="nd-tag" style={{ background: `color-mix(in srgb, ${tagColor(t.tag)} 16%, transparent)`, color: tagColor(t.tag) }}>
                          {t.tag}
                        </span>
                      )}
                      {t.time && <span className="text-[10px] tabular-nums" style={{ color: 'var(--nd-text-3)' }}>{t.time}</span>}
                    </span>
                  </div>
                  {!done && (
                    <button
                      className="nd-b nd-b--icon nd-b--xs flex-none"
                      title={linked ? 'Linked to the focus timer' : `Focus on “${t.title}”`}
                      aria-label={linked ? `${t.title} is linked to the focus timer` : `Start a focus session for ${t.title}`}
                      onClick={() => startFocusFor(t)}
                      style={linked ? { color: 'var(--nd-primary)', background: 'var(--nd-primary-soft)' } : undefined}
                    >
                      <Play size={11} fill={linked ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {openCount > railTasks.filter((t) => t.status !== 'done').length && (
          <button className="nd-b nd-b--ghost nd-b--xs w-full mt-2 justify-center" onClick={() => navigate('/tasks')}>
            All {openCount} open tasks <ChevronRight size={11} />
          </button>
        )}
      </section>

      {/* ---------- Habits: honest seven-day grid ---------- */}
      <section className="nd-widget" aria-label="Habits">
        <div className="nd-widget-head">
          <h3 className="nd-widget-title">
            <HeartPulse size={14} /> Habits
          </h3>
          <span className="nd-eyebrow ml-auto">Last 7 days</span>
        </div>
        {habits.length === 0 ? (
          <div className="flex items-center gap-2.5">
            <SparkNote size={34} className="flex-none" />
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--nd-text)' }}>No habits yet</div>
              <div className="text-[11px]" style={{ color: 'var(--nd-text-3)' }}>Create one to start a streak — a day at a time.</div>
              <button className="nd-b nd-b--secondary nd-b--xs mt-1.5" onClick={() => navigate('/habit')}>
                <Plus size={11} /> New habit
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 mb-1" aria-hidden>
              <span className="flex-1" />
              <span className="flex gap-[3px]">
                {lastSeven.map((d, i) => (
                  <span key={`${d.key}-${i}`} className="text-[8px] font-bold" style={{ width: 17, textAlign: 'center', color: 'var(--nd-text-3)' }}>
                    {d.letter}
                  </span>
                ))}
              </span>
            </div>
            {habits.slice(0, 4).map((h) => (
              <div key={h.id} className="nk-habit">
                <span className="nd-space-dot flex-none" style={{ background: h.color, width: 7, height: 7 }} aria-hidden />
                <span className="nk-habit-name truncate" title={h.name}>{h.name}</span>
                <span className="nk-habit-streak" title={`${habitWeekTotal(h)} of ${h.target} ${h.unit} this week`}>
                  {habitWeekTotal(h)}/{h.target}
                </span>
                <span className="nk-habit-days">
                  {lastSeven.map((d) => {
                    const count = h.days[d.key] ?? 0;
                    const on = count > 0;
                    return (
                      <button
                        key={d.key}
                        className={cn('nk-habit-dot', on && 'is-on')}
                        onClick={() => toggleDay(h.id, d.key)}
                        aria-pressed={on}
                        aria-label={`${h.name} on ${d.key}: ${on ? `${count} logged` : 'not logged'}`}
                        title={`${h.name} · ${d.key}${on ? ` · ${count}` : ''}`}
                      >
                        {on ? '✓' : ''}
                      </button>
                    );
                  })}
                </span>
              </div>
            ))}
            <div className="flex items-center gap-2 mt-2">
              <button className="nd-b nd-b--ghost nd-b--xs" onClick={() => navigate('/habit')}>
                Open habits <ChevronRight size={11} />
              </button>
              {habits.length > 4 && <span className="text-[10px]" style={{ color: 'var(--nd-text-3)' }}>+{habits.length - 4} more</span>}
            </div>
          </div>
        )}
      </section>

      {/* ---------- Calendar companion ---------- */}
      <section className="nd-widget nk-cal" aria-label="Calendar">
        <div className="nk-cal-head">
          <h3 className="nd-widget-title"><CalendarDays size={14} /> Calendar</h3>
          <button className="nd-b nd-b--ghost nd-b--xs" onClick={() => navigate('/calendar')}>
            Open <ChevronRight size={11} />
          </button>
        </div>
        <MiniMonthCalendar
          notes={notes}
          selected={selectedDate}
          onSelect={(key) => setSelectedDate(key)}
        />
        <div className="nk-cal-selected">
          {isToday ? 'Today' : new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
          {' · '}
          {tasks.filter((t) => t.due === selectedDate).length} task{tasks.filter((t) => t.due === selectedDate).length === 1 ? '' : 's'}
          {' · '}
          {notes.filter((n) => (n.createdAt || '').slice(0, 10) === selectedDate).length} note{notes.filter((n) => (n.createdAt || '').slice(0, 10) === selectedDate).length === 1 ? '' : 's'}
        </div>
        <div className="nk-cal-legend">
          <span><i style={{ background: 'var(--nd-chart-2)' }} /> tasks</span>
          <span><i style={{ background: 'var(--nd-chart-3)' }} /> notes</span>
          <span><i style={{ background: 'var(--nd-chart-1)' }} /> focus</span>
        </div>
      </section>
    </>
  );
};

export default RightRail;
