// ============================================================
// NikNote — Home
//
// The layout is the approved concept, measured rather than remembered:
//
//   ┌─────────┬──────────────────────────┬───────────────┐
//   │ mark    │  Your ideas,             │  May 2026     │
//   │ icons   │  neatly kept.            │  calendar     │
//   │         │  [ + New note ]          ├───────────────┤
//   │         │  ┌────────┐ ┌────────┐   │   ◯ 25:00     │
//   │         │  │ note   │ │ note   │   │   Focus       │
//   │         │  └────────┘ └────────┘   ├───────────────┤
//   │         │  ┌────────┐ ┌────────┐   │ Money spent   │
//   │         │  │ note   │ │ note   │   │ Habits done   │
//   └─────────┴──────────────────────────┴───────────────┘
//
// Four notes in a 2x2 block, not a list: the concept shows note *covers*, and
// a cover needs a body. The rail is one column divided by hairlines, not three
// stacked cards — that is what makes it read as a panel instead of a pile.
//
// Every number comes from the same stores the tracker pages use.
// ============================================================

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, ArrowRight, Check, Sparkles, BookOpen, Wallet, Flame, Clock3 } from 'lucide-react';
import { DesktopShell } from '@/components/desktop/DesktopShell';
import { useDesktopNotes } from '@/components/desktop/notes';
import { useTasks, useDesktopHabits, greeting, type NikTask } from '@/components/desktop/store';
import { useMoneyStore } from '@/components/desktop/useMoneyStore';
import { useAccountName } from '@/hooks/useAccountName';
import { StickyWall } from '@/components/stickies/StickyWall';
import { NikNoteWheel } from '@/components/brand/NikNoteWheel';
import { workspaceWheel } from '@/content/wheels';
import { cn } from '@/lib/utils';
import '@/pages/home-clean.css';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Days of a month grid, Monday first, with the blanks before the 1st. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month, 1);
  // getDay(): 0 = Sunday. The grid starts on Monday, so Sunday becomes slot 6.
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const dayKeyOf = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export default function DesktopHome() {
  const navigate = useNavigate();
  // `useAccountName` returns { fullName, firstName }, not a string. Interpolating
  // the object into the greeting printed "[object Object]" — the hook is right,
  // this call site was not reading it. The welcome line wants the first name;
  // the full name is long enough to wrap the display type onto a third line.
  const { firstName, fullName } = useAccountName();
  const greet = greeting();
  const { notes } = useDesktopNotes();
  const { tasks, toggleDone, addTask } = useTasks();
  const { habits } = useDesktopHabits();
  const money = useMoneyStore();

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [draft, setDraft] = useState('');

  const today = dayKeyOf(now.getFullYear(), now.getMonth(), now.getDate());
  const cells = useMemo(() => monthGrid(year, month), [year, month]);

  const open = tasks.filter((t) => t.status !== 'done');
  const todayTasks = open.filter((t) => !t.due || t.due <= today).slice(0, 5);
  const doneCount = tasks.filter((t) => t.status === 'done' && (t.doneAt ?? '').slice(0, 10) === today).length;

  const habitsToday = habits.filter((h) => (h.days[today] ?? 0) > 0).length;
  const habitTarget = habits.reduce((n, h) => n + Math.max(1, Math.round((h.target || 7) / 7)), 0) || habits.length;

  // Four covers for the 2x2 block. Pinned and recently edited first, because
  // that is what the reader wants to pick up again.
  const covers = useMemo(
    () => [...notes].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')).slice(0, 4),
    [notes],
  );

  const budget = money.budget;
  const spent = money.summary.monthExpense;
  const spentPct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const habitPct = habitTarget > 0 ? Math.min(100, Math.round((habitsToday / habitTarget) * 100)) : 0;

  const monthEnd = new Date(year, month + 1, 0);
  const dueThisMonth = open.filter((t) => t.due && t.due >= dayKeyOf(year, month, 1) && t.due <= dayKeyOf(year, month, monthEnd.getDate()));

  const shiftMonth = (by: number) => {
    const d = new Date(year, month + by, 1);
    setMonth(d.getMonth());
    setYear(d.getFullYear());
  };

  const submitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    addTask(title, 'todo', today);
    setDraft('');
  };

  const taskRow = (t: NikTask) => (
    <li key={t.id} className="hc-task">
      <button className="hc-check" onClick={() => toggleDone(t)} aria-label={`Mark "${t.title}" done`} title="Mark done">
        <Check size={12} strokeWidth={3} />
      </button>
      <span className="hc-task-title">{t.title}</span>
      {t.due && t.due < today && <span className="hc-late">late</span>}
      {t.time && <span className="hc-task-time">{t.time}</span>}
    </li>
  );

  return (
    <DesktopShell>
      <div className="hc">
        <div className="hc-grid">
          {/* ------------------------------------------------ left: writing */}
          <section className="hc-col hc-col-write">
            <header className="hc-intro">
              <p className="hc-eyebrow">
                {greet.text}
                {/* Fall back to the full name, then to nothing: an anonymous
                    account has neither, and "Good Afternoon, " with a dangling
                    comma is the same class of bug as the object. */}
                {(firstName || fullName) ? `, ${firstName || fullName}` : ''}
              </p>
              <h1 className="hc-display">
                Your ideas,
                <br />
                neatly kept.
              </h1>
              <button className="hc-cta" onClick={() => navigate('/editor')}>
                <Plus size={16} strokeWidth={2.6} />
                New note
              </button>
            </header>

            {/* The 2x2 cover block from the concept. An empty workspace shows
                the same box with the next action inside it, not a blank card. */}
            {covers.length === 0 ? (
              <div className="hc-covers hc-covers-empty">
                <button
                  className="hc-cover hc-cover-blank"
                  style={{ ['--hc-cover-i' as string]: 0 }}
                  onClick={() => navigate('/editor')}
                >
                  <span className="hc-cover-title">Your first note</span>
                  <span className="hc-cover-preview">Everything starts with one page.</span>
                </button>
                <button
                  className="hc-cover hc-cover-blank"
                  style={{ ['--hc-cover-i' as string]: 1 }}
                  onClick={() => navigate('/study')}
                >
                  <span className="hc-cover-title">Or open a PDF</span>
                  <span className="hc-cover-preview">Summary, map and a walkthrough.</span>
                </button>
              </div>
            ) : (
              <div className="hc-covers">
                {covers.map((n, i) => (
                  <button
                    key={n.id}
                    className="hc-cover"
                    style={{ ['--hc-cover-i' as string]: i }}
                    onClick={() => navigate(`/editor/${n.id}`)}
                  >
                    <span className="hc-cover-title">{n.title || 'Untitled'}</span>
                    <span className="hc-cover-preview">{n.preview || 'Empty note'}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="hc-notes-foot">
              <button className="hc-link" onClick={() => navigate('/notebooks')}>
                <BookOpen size={12} /> All notes <ArrowRight size={12} />
              </button>
              <button className="hc-link" onClick={() => navigate('/study')}>
                <Sparkles size={12} /> Study Studio
              </button>
            </div>

            {/* Today's list, under the covers: the concept has the rail for the
                month meter, and a task list belongs with the writing. */}
            <div className="hc-block hc-tasks-block">
              <div className="hc-block-head">
                <h2 className="hc-label">Today</h2>
                <span className="hc-count">
                  {doneCount}/{tasks.length} done
                </span>
              </div>

              <form className="hc-newtask" onSubmit={submitDraft}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Add a task and press enter"
                  aria-label="New task"
                  maxLength={160}
                />
                <button type="submit" aria-label="Add task" disabled={!draft.trim()}>
                  <Plus size={14} strokeWidth={2.6} />
                </button>
              </form>

              {todayTasks.length === 0 ? (
                <div className="hc-empty hc-empty-tight">
                  <Sparkles size={16} />
                  <p>Clear for today.</p>
                </div>
              ) : (
                <ul className="hc-tasks">{todayTasks.map(taskRow)}</ul>
              )}

              {open.length > todayTasks.length && (
                <button className="hc-link hc-more" onClick={() => navigate('/routine')}>
                  {open.length - todayTasks.length} more open <ArrowRight size={12} />
                </button>
              )}
            </div>

          </section>

          {/* The wall, in the middle of the page. A sticky written here is the
              same sticky the phone shows and the editor can pin. */}
          <section className="hc-col hc-col-wall" aria-label="Sticky notes">
            <StickyWall surface="home" />
          </section>

          {/* ------------------------------------------------ right: the month
              One column, three sections, hairlines between. This is the panel
              in the concept: calendar, then the focus dial, then the two
              meters. */}
          <aside className="hc-col hc-col-rail">
            <div className="hc-rail-section hc-cal" style={{ ['--hc-rail-i' as string]: 0 }}>
              <div className="hc-cal-head">
                <h2 className="hc-cal-title">
                  {MONTHS[month]} {year}
                </h2>
                <div className="hc-cal-nav">
                  <button onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button>
                  <button onClick={() => shiftMonth(1)} aria-label="Next month">›</button>
                </div>
              </div>

              <div className="hc-dow" aria-hidden>
                {DOW.map((d, i) => (
                  <span key={i}>{d}</span>
                ))}
              </div>

              <div className="hc-grid-days" role="grid" aria-label={`${MONTHS[month]} ${year}`}>
                {cells.map((d, i) => {
                  if (d === null) return <span key={`b${i}`} className="hc-day is-blank" />;
                  const key = dayKeyOf(year, month, d);
                  const isToday = key === today;
                  const hasTask = dueThisMonth.some((t) => t.due === key);
                  return (
                    <span
                      key={key}
                      className={cn('hc-day', isToday && 'is-today', hasTask && 'is-busy')}
                      title={hasTask ? `${MONTHS[month]} ${d} — tasks due` : `${MONTHS[month]} ${d}`}
                      role="gridcell"
                    >
                      {d}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="hc-rail-section hc-focus-section" style={{ ['--hc-rail-i' as string]: 1 }}>
              <button className="hc-focus" onClick={() => navigate('/focus')}>
                <svg viewBox="0 0 200 200" className="hc-dial" aria-hidden>
                  <circle cx="100" cy="100" r="88" className="hc-dial-track" />
                  {/* Open arc, as drawn in the concept: it is an invitation,
                      not a progress claim. The gap sits at the upper right. */}
                  <circle cx="100" cy="100" r="88" className="hc-dial-arc" />
                </svg>
                <span className="hc-focus-copy">
                  <b>25:00</b>
                  <span>Focus</span>
                </span>
              </button>
            </div>

            <div className="hc-rail-section hc-meters" style={{ ['--hc-rail-i' as string]: 2 }}>
              <div className="hc-meter-item">
                <div className="hc-meter-row">
                  <span className="hc-meter-label">
                    <Wallet size={12} /> Money spent
                  </span>
                  <span className="hc-meter-value">
                    {budget > 0 ? (
                      <>
                        {money.currency === 'INR' ? '₹' : '$'}
                        {spent.toLocaleString('en-IN')}
                        <small>
                          {' '}
                          / {money.currency === 'INR' ? '₹' : '$'}
                          {budget.toLocaleString('en-IN')}
                        </small>
                      </>
                    ) : (
                      '—'
                    )}
                  </span>
                </div>
                <div className="hc-meter" role="img" aria-label={`${spentPct}% of the monthly budget spent`}>
                  <i className={cn(spentPct > 90 && 'is-over')} style={{ width: `${spentPct}%` }} />
                </div>
                <button className="hc-link" onClick={() => navigate('/money')}>
                  {budget > 0 ? 'Open tracker' : 'Set a budget'} <ArrowRight size={11} />
                </button>
              </div>

              <div className="hc-meter-item">
                <div className="hc-meter-row">
                  <span className="hc-meter-label">
                    <Flame size={12} /> Habits done
                  </span>
                  <span className="hc-meter-value">
                    {habits.length ? `${habitsToday} / ${habitTarget}` : '—'}
                  </span>
                </div>
                <div className="hc-meter" role="img" aria-label={`${habitsToday} of ${habitTarget} habits logged`}>
                  <i className="is-blue" style={{ width: `${habitPct}%` }} />
                </div>
                <button className="hc-link" onClick={() => navigate('/habit')}>
                  {habits.length ? 'Open habits' : 'Add a habit'} <ArrowRight size={11} />
                </button>
              </div>
            </div>

            <div className="hc-rail-section hc-rail-study" style={{ ['--hc-rail-i' as string]: 3 }}>
              <button className="hc-study" onClick={() => navigate('/study')}>
                <span className="hc-study-icon">
                  <Clock3 size={13} />
                </span>
                <span>
                  <b>Study Studio</b>
                  <small>PDF → map &amp; walkthrough</small>
                </span>
                <ArrowRight size={12} />
              </button>
            </div>
          </aside>
        </div>

        {/* ---------------------------------------------------- the wheel
            Full width, under the three columns, instead of wedged at the
            bottom of the writing column. At 158px the dial could hold eight
            petals and nothing else — the labels had to be painted on the
            fills, where "AI assistant" broke into three lines and "Focus
            timer" ran past the rim. Given its own band the wheel can be a
            real size, and the eight names sit beside it as 44px targets. */}
        <section className="hc-wheel" aria-label={workspaceWheel.name}>
          <NikNoteWheel
            label={workspaceWheel.name}
            purpose={workspaceWheel.purpose}
            segments={workspaceWheel.segments}
            size={200}
          />
        </section>
      </div>
    </DesktopShell>
  );
}
