// ============================================================
// NikNote Desktop — Habit Tracker
//
// Before this page existed the sidebar's "Habit Tracker" entry
// navigated to /habit, which renders the *mobile* app full screen:
// no shell, no breadcrumb, and a greeting as the h1. Desktop users
// fell out of the product.
//
// This reads and writes the same RoutineProvider store across screen sizes,
// so a completion on desktop is immediately available on a phone.
// ============================================================

import React, { useMemo, useState } from 'react';
import { Plus, Check, Flame, TrendingUp, RotateCcw, Trash2, Archive } from 'lucide-react';
import { DesktopShell } from '@/components/desktop/DesktopShell';
import { RoutineProvider, useRoutine } from '@/components/habits/RoutineProvider';
import { entryKey, toDay } from '@/lib/trackers';
import type { Habit } from '@/lib/routineStore';
import { cn } from '@/lib/utils';

/** The 7 days ending today, oldest first — a fixed week strip like a paper tracker. */
function lastSevenDays(): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - i);
    out.push(toDay(d));
  }
  return out;
}

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function HabitRow({ habit, days }: { habit: Habit; days: string[] }) {
  const { state, toggleHabitDone, deleteHabit, updateHabit } = useRoutine();
  const today = toDay(new Date());

  const doneDays = days.filter((d) => (state.entries[entryKey(habit.id, d)]?.v ?? 0) >= habit.target);
  /** Consecutive completed days ending today (today counts only when done). */
  const streak = useMemo(() => {
    let n = 0;
    for (let i = days.length - 1; i >= 0; i -= 1) {
      if ((state.entries[entryKey(habit.id, days[i])]?.v ?? 0) >= habit.target) n += 1;
      else break;
    }
    return n;
  }, [state.entries, habit.id, habit.target, days]);

  const doneToday = (state.entries[entryKey(habit.id, today)]?.v ?? 0) >= habit.target;

  return (
    <div className="nk-habit-row">
      <div className="nk-habit-id">
        <span className="nk-habit-dot" style={{ background: habit.color }} aria-hidden />
        <div className="min-w-0">
          <p className="nk-habit-name">{habit.name}</p>
          <p className="nk-habit-meta">
            {habit.target} {habit.type === 'water' ? 'glasses' : habit.type === 'sleep' ? 'hours' : habit.type === 'minutes' ? 'minutes' : 'times'}
            {streak > 0 && (
              <>
                {' · '}
                <Flame size={11} className="inline -mt-px" aria-hidden /> {streak} day{streak === 1 ? '' : 's'} streak
              </>
            )}
          </p>
        </div>
      </div>

      <div className="nk-habit-week" role="group" aria-label={`Last seven days for ${habit.name}`}>
        {days.map((d, i) => {
          const v = state.entries[entryKey(habit.id, d)]?.v ?? 0;
          const done = v >= habit.target;
          const isToday = d === today;
          return (
            <button
              key={d}
              type="button"
              className={cn('nk-habit-day', done && 'is-done', isToday && 'is-today')}
              style={done ? { background: habit.color, borderColor: habit.color } : undefined}
              onClick={() => toggleHabitDone(habit, d)}
              aria-pressed={done}
              title={`${d}${done ? ' — done' : ' — not done'}`}
            >
              <span className="nk-habit-day-label">{DOW[new Date(d).getDay()]}</span>
              {done ? <Check size={13} /> : <span className="nk-habit-day-num">{d.slice(8)}</span>}
            </button>
          );
        })}
      </div>

      <div className="nk-habit-actions">
        <span className="nk-habit-count">{doneDays.length}/7</span>
        <button
          type="button"
          className={cn('nd-btn-cta', doneToday && 'nd-btn-ghost')}
          onClick={() => toggleHabitDone(habit)}
        >
          {doneToday ? 'Undo today' : 'Done today'}
        </button>
        <button
          type="button"
          className="nd-icon-btn"
          title={`Archive ${habit.name}`}
          onClick={() => updateHabit(habit.id, { archived: true })}
        >
          <Archive size={15} />
        </button>
        <button
          type="button"
          className="nd-icon-btn !text-[#DC2626]"
          title={`Delete ${habit.name}`}
          onClick={() => deleteHabit(habit.id)}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

function NewHabitForm({ onDone }: { onDone: () => void }) {
  const { addHabit } = useRoutine();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('1');
  const [type, setType] = useState<Habit['type']>('times');

  const submit = () => {
    const t = Math.max(1, Math.min(99, Number(target) || 1));
    if (!name.trim()) return;
    addHabit({
      name: name.trim(),
      category: 'other',
      icon: '✅',
      color: '#de5b3f',
      type,
      target: t,
      days: [0, 1, 2, 3, 4, 5, 6],
      reminderOn: false,
      reminders: [],
    });
    setName('');
    setTarget('1');
    onDone();
  };

  return (
    <div className="nd-card nk-habit-new">
      <input
        autoFocus
        className="nd-input"
        placeholder="Habit name — e.g. Read 20 pages"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
          if (e.key === 'Escape') onDone();
        }}
      />
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        <input
          className="nd-input w-full sm:!w-24"
          inputMode="numeric"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          aria-label="Daily target"
        />
        <select className="nd-select w-full sm:w-auto" value={type} onChange={(e) => setType(e.target.value as Habit['type'])} aria-label="Target unit">
          <option value="times">times</option>
          <option value="minutes">minutes</option>
          <option value="water">glasses</option>
          <option value="sleep">hours</option>
        </select>
        <button type="button" className="nd-btn-cta w-full justify-center sm:w-auto" onClick={submit}>Add habit</button>
        <button type="button" className="nd-btn-ghost w-full justify-center sm:w-auto" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

const HabitBoard: React.FC = () => {
  const { activeHabits, state } = useRoutine();
  const [adding, setAdding] = useState(false);
  const days = useMemo(lastSevenDays, []);
  const today = toDay(new Date());

  const doneToday = activeHabits.filter(
    (h) => (state.entries[entryKey(h.id, today)]?.v ?? 0) >= h.target,
  ).length;

  const weekRate = useMemo(() => {
    if (!activeHabits.length) return 0;
    const cells = activeHabits.length * days.length;
    const done = activeHabits.reduce(
      (sum, h) => sum + days.filter((d) => (state.entries[entryKey(h.id, d)]?.v ?? 0) >= h.target).length,
      0,
    );
    return Math.round((done / cells) * 100);
  }, [activeHabits, days, state.entries]);

  return (
    <DesktopShell counts={{ notes: 0, trash: 0 }}>
      <div className="mx-auto w-full max-w-[900px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <div className="nd-anim flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-start sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>Habit Tracker</h1>
            <p className="mt-1 text-[13px]" style={{ color: 'var(--nd-text-2)' }}>
              {activeHabits.length === 0
                ? 'No habits yet — add the first one to start a streak.'
                : `${doneToday} of ${activeHabits.length} done today · ${weekRate}% this week`}
            </p>
          </div>
          <button type="button" className="nd-btn-cta w-full justify-center sm:w-auto" onClick={() => setAdding(true)}>
            <Plus size={15} /> New habit
          </button>
        </div>

        <div className="mt-6 flex flex-col gap-3 nd-anim nd-anim-1">
          {adding && <NewHabitForm onDone={() => setAdding(false)} />}

          {activeHabits.length === 0 && !adding ? (
            <div className="nd-card p-10 text-center">
              <p className="text-[13px]" style={{ color: 'var(--nd-text-2)' }}>Habits you add here also show up in the mobile app.</p>
              <button type="button" className="nd-btn nd-btn--primary mt-4" onClick={() => setAdding(true)}>
                <Plus size={15} /> Add your first habit
              </button>
            </div>
          ) : (
            <div className="nd-card p-2">
              {activeHabits.map((h) => (
                <HabitRow key={h.id} habit={h} days={days} />
              ))}
            </div>
          )}
        </div>

        {activeHabits.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-3 nd-anim nd-anim-2 sm:mt-6 sm:grid-cols-3">
            <div className="nd-card p-4">
              <Flame size={16} style={{ color: 'var(--nd-coral-deep)' }} />
              <p className="mt-2 text-[22px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>{doneToday}</p>
              <p className="text-[11.5px] font-medium uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>Done today</p>
            </div>
            <div className="nd-card p-4">
              <TrendingUp size={16} style={{ color: 'var(--nd-success)' }} />
              <p className="mt-2 text-[22px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>{weekRate}%</p>
              <p className="text-[11.5px] font-medium uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>Week completion</p>
            </div>
            <div className="nd-card p-4">
              <RotateCcw size={16} style={{ color: 'var(--nd-info)' }} />
              <p className="mt-2 text-[22px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>{activeHabits.length}</p>
              <p className="text-[11.5px] font-medium uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>Active habits</p>
            </div>
          </div>
        )}
      </div>
    </DesktopShell>
  );
};

const DesktopHabit: React.FC = () => (
  <RoutineProvider>
    <HabitBoard />
  </RoutineProvider>
);

export default DesktopHabit;
