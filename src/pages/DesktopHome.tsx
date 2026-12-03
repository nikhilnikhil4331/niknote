// ============================================================
// NikNote 2.0 — Home / Daily Workspace
//
// The dashboard answers three questions in order:
//   1. What should I do now?      → greeting, quick actions, rail
//   2. What have I been doing?    → Continue working
//   3. How am I progressing?      → adaptive analytics
//
// Audit fixes encoded here:
//   • no oversized empty container — an empty workspace is a
//     compact illustrated card with its next action;
//   • no duplicate "Focus Insights" heading — analytics owns one
//     title and Focus Insights is a tab inside it;
//   • metric labels are short, full, and never truncated;
//   • the timer sits in normal flow inside a sticky rail, so it
//     can never be clipped by the viewport;
//   • every number shown comes from the real stores.
// ============================================================

import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PenLine, Zap, CheckSquare, LayoutTemplate, FileUp, Sparkles, ScanLine,
  Plus, Check, NotebookPen, Search, LayoutGrid, List, Star, Pin, X,
  FolderOpen, Flame, ChevronRight, MoreHorizontal, ArrowUpRight,
} from 'lucide-react';
import { DesktopShell } from '@/components/desktop/DesktopShell';
import { HomeHero } from '@/components/desktop/HomeHero';
import { PaperPreview } from '@/components/desktop/widgets';
import { RightRail } from '@/components/desktop/RightRail';
/**
 * The analytics panel is the only thing on this page that needs recharts
 * (~410 KB). Loading it lazily keeps the chart library out of the dashboard's
 * critical path; the skeleton holds the exact same box so nothing shifts.
 */
const AnalyticsPanel = lazy(() =>
  import('@/components/desktop/analytics/AnalyticsPanel').then((m) => ({ default: m.AnalyticsPanel })),
);
import { useDesktopNotes, type DNote } from '@/components/desktop/notes';
import {
  useLocalStore, useTasks, useNoteMeta, useDesktopHabits, todayKey,
  greeting, TASK_TAGS, timeAgo,
} from '@/components/desktop/store';
import { doneTodayCount, overdueCount } from '@/lib/productivity';
import { useAccountName } from '@/hooks/useAccountName';
import { useStreak } from '@/hooks/useStreak';
import { usePremiumContext } from '@/contexts/PremiumContext';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { CompassStar, SparkNote, EmptyPaper } from '@/components/desktop/brand-icons';

type NotesTab = 'all' | 'quick' | 'pinned' | 'recent' | 'favorites';

const NOTES_TABS: { id: NotesTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'quick', label: 'Quick' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'recent', label: 'Recent' },
  { id: 'favorites', label: 'Starred' },
];

const FOLDER_COLORS = ['#3285ed', '#c0445c', '#a58200', '#3f7f52', '#7b6bd6', '#b8593f'];

const DesktopHome: React.FC = () => {
  const navigate = useNavigate();
  const account = useAccountName();
  const { isPremium } = usePremiumContext();
  const { user, guest, active, trashed, loading, openNote, openNew, trashNote } = useDesktopNotes();
  const { tasks, addTask } = useTasks();
  const { isFav, toggleFav, isPinned, togglePinned } = useNoteMeta();
  const { habits } = useDesktopHabits();
  const { streak } = useStreak();

  // ---------- greeting ----------
  const greet = greeting();
  const now = new Date();
  const dayLong = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const today = todayKey();

  // ---------- real badges ----------
  const localStreak = useMemo(() => {
    const days = new Set(active.map((n) => (n.updatedAt || '').slice(0, 10)));
    habits.forEach((h) => Object.entries(h.days).forEach(([d, c]) => { if (c > 0) days.add(d); }));
    let count = 0;
    const d = new Date();
    const key = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    if (!days.has(key(d))) d.setDate(d.getDate() - 1);
    while (days.has(key(d))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }, [active, habits]);
  const streakDays = guest ? localStreak : Math.max(streak.currentStreak, localStreak);
  const doneToday = doneTodayCount(tasks);
  const overdue = overdueCount(tasks);
  const todayOpenTasks = tasks.filter((t) => t.status !== 'done' && t.due === today);

  // ---------- notes section ----------
  const [tab, setTab] = useState<NotesTab>('all');
  const [noteQuery, setNoteQuery] = useState('');
  const [view, setView] = useLocalStore<'grid' | 'list'>('niknote.desktop.homeNotesView', 'grid');

  const folders = useMemo(
    () => Array.from(new Set(active.map((n) => n.folder).filter(Boolean) as string[])),
    [active],
  );
  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of active) if (n.folder) map.set(n.folder, (map.get(n.folder) ?? 0) + 1);
    return map;
  }, [active]);

  const filteredNotes = useMemo(() => {
    let list = active;
    switch (tab) {
      case 'quick': list = list.filter((n) => n.title.toLowerCase().startsWith('quick note')); break;
      case 'pinned': list = list.filter((n) => isPinned(n.id)); break;
      case 'recent': {
        const cutoff = Date.now() - 14 * 86400000;
        list = list.filter((n) => new Date(n.updatedAt).getTime() >= cutoff);
        break;
      }
      case 'favorites': list = list.filter((n) => isFav(n.id)); break;
      default: break;
    }
    const q = noteQuery.trim().toLowerCase();
    if (q) list = list.filter((n) => n.title.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q)));
    if (tab === 'all') list = [...list.filter((n) => isPinned(n.id)), ...list.filter((n) => !isPinned(n.id))];
    return list;
  }, [active, tab, noteQuery, isPinned, isFav]);

  const shownNotes = filteredNotes.slice(0, view === 'grid' ? 6 : 7);
  const recentNote = active[0];

  /* In the plain "Continue working" grid, the newest note is the thing you
     actually came back for, so it gets a wider card and the rest act as
     reference. Any filter or search means the user is looking for something
     specific, and then all cards deserve equal weight — hence the conditions. */
  const leadId =
    view === 'grid' && tab === 'all' && !noteQuery.trim() && shownNotes.length > 1
      ? shownNotes[0].id
      : null;

  // ---------- new task modal (also opened by Quick create) ----------
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskTag, setTaskTag] = useState<string>(TASK_TAGS[0].name);
  const [taskTime, setTaskTime] = useState('');
  const [taskDue, setTaskDue] = useState(today);
  const taskTitleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (taskModalOpen) window.setTimeout(() => taskTitleRef.current?.focus(), 60);
  }, [taskModalOpen]);

  useEffect(() => {
    const open = () => setTaskModalOpen(true);
    window.addEventListener('nik:new-task', open);
    return () => window.removeEventListener('nik:new-task', open);
  }, []);

  const submitNewTask = () => {
    const title = taskTitle.trim();
    if (!title) return;
    addTask(title, 'todo', taskDue, { tag: taskTag, time: taskTime || undefined });
    toast.success(`Task added: “${title}”`);
    setTaskTitle('');
    setTaskTime('');
    setTaskModalOpen(false);
  };

  // ---------- quick actions (all real) ----------
  const quickNote = () =>
    openNew({ title: `Quick Note · ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` });

  const QUICK: { label: string; sub: string; icon: React.ElementType; onClick: () => void; primary?: boolean }[] = [
    { label: 'New note', sub: 'Blank page', icon: PenLine, onClick: () => openNew(), primary: true },
    { label: 'Quick note', sub: 'Instant', icon: Zap, onClick: quickNote },
    { label: 'New task', sub: 'Plan today', icon: CheckSquare, onClick: () => setTaskModalOpen(true) },
    { label: 'Template', sub: 'Library', icon: LayoutTemplate, onClick: () => navigate('/templates') },
    { label: 'Focus', sub: '25 min', icon: Sparkles, onClick: () => navigate('/focus') },
  ];
  const MORE_QUICK: { label: string; icon: React.ElementType; onClick: () => void }[] = [
    { label: 'Upload PDF', icon: FileUp, onClick: () => navigate('/pdf-editor') },
    { label: 'Scan notes', icon: ScanLine, onClick: () => navigate('/scan-notes') },
    { label: 'AI generate', icon: Sparkles, onClick: () => navigate('/ai') },
  ];
  const [moreOpen, setMoreOpen] = useState(false);

  const displayName = guest ? 'there' : account.fullName?.split(' ')[0] || user?.email?.split('@')[0] || 'there';

  /** Header for the notes region — honest about what is filtered. */
  const notesHeading = tab === 'all' ? 'Continue working' : `${NOTES_TABS.find((t) => t.id === tab)?.label} notes`;

  // ---------- on this day (real notes created on today's date) ----------
  const dayNotes = useMemo(() => {
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return active
      .filter((n) => (n.createdAt || '').slice(0, 10) === stamp)
      .slice(0, 4)
      .map((n) => ({ id: n.id, title: n.title }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <DesktopShell counts={{ notes: active.length, trash: trashed.length }} folders={folders}>
      <div className="nk-dash">
        {/* ==================== MAIN ==================== */}
        <div className="nk-main">
          {/* ---------- hero ---------- */}
          <HomeHero
            name={displayName}
            noteCount={active.length}
            doneToday={doneToday}
            streakDays={streakDays}
            onWrite={() => openNew()}
            onAddTask={() => setTaskModalOpen(true)}
          />

          {/* ---------- quick actions strip ---------- */}
          <section aria-label="Quick actions" className="nd-anim nd-anim-1">
            <div className="nk-qa">
              {QUICK.map((q) => {
                const Icon = q.icon;
                return (
                  <button
                    key={q.label}
                    className={cn('nk-qa-tile', q.primary && 'is-primary')}
                    onClick={q.onClick}
                    title={`${q.label} — ${q.sub}`}
                  >
                    <span className="nk-qa-ico"><Icon size={15} /></span>
                    <span className="min-w-0">
                      <span className="nk-qa-label">{q.label}</span>
                      <span className="nk-qa-sub">{q.sub}</span>
                    </span>
                  </button>
                );
              })}
              <div className="relative">
                <button
                  className="nk-qa-tile w-full"
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  title="More creation tools"
                >
                  <span className="nk-qa-ico"><Plus size={15} /></span>
                  <span className="min-w-0">
                    <span className="nk-qa-label">More</span>
                    <span className="nk-qa-sub">PDF, scan</span>
                  </span>
                </button>
                {moreOpen && (
                  <>
                    <div className="fixed inset-0 z-50" onClick={() => setMoreOpen(false)} />
                    <div className="nd-menu" style={{ right: 0, top: 44, minWidth: 190 }}>
                      {MORE_QUICK.map((m) => {
                        const Icon = m.icon;
                        return (
                          <button key={m.label} onClick={() => { setMoreOpen(false); m.onClick(); }}>
                            <Icon size={14} /> {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* ---------- spaces strip ---------- */}
          {folders.length > 0 && (
            <section aria-label="Spaces" className="nd-anim nd-anim-2">
              <div className="flex gap-2 overflow-x-auto pb-1" role="list">
                {folders.map((f, i) => (
                  <button
                    key={f}
                    role="listitem"
                    className="nd-b nd-b--secondary nd-b--sm flex-none"
                    onClick={() => navigate(`/notebooks?space=${encodeURIComponent(f)}`)}
                    title={`Open ${f}`}
                  >
                    <FolderOpen size={13} style={{ color: FOLDER_COLORS[i % FOLDER_COLORS.length] }} />
                    {f}
                    <span className="nd-cnt" style={{ marginLeft: 2, fontSize: 10, color: 'var(--nd-text-3)' }}>
                      {folderCounts.get(f) ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* ---------- continue working ---------- */}
          <section aria-labelledby="nk-notes-title" className="nd-anim nd-anim-3">
            <div className="nk-head">
              <h2 id="nk-notes-title">
                {tab === 'all' && <CompassStar size={14} style={{ color: 'var(--nd-warning)' }} />}
                {notesHeading}
              </h2>
              {active.length > 0 && <span className="nk-head-meta">{active.length} total</span>}
              <div className="nk-head-tools">
                <div className="nd-tabs" role="tablist" aria-label="Filter notes">
                  {NOTES_TABS.map((t) => (
                    <button
                      key={t.id}
                      role="tab"
                      aria-selected={tab === t.id}
                      onClick={() => setTab(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--nd-text-3)' }} />
                  <input
                    className="nd-field !h-7 !w-[150px] !pl-7 !text-[12px]"
                    placeholder="Find a note…"
                    value={noteQuery}
                    onChange={(e) => setNoteQuery(e.target.value)}
                    aria-label="Search within notes"
                  />
                  {noteQuery && (
                    <button
                      className="absolute right-1.5 top-1/2 -translate-y-1/2"
                      onClick={() => setNoteQuery('')}
                      aria-label="Clear note search"
                    >
                      <X size={11} style={{ color: 'var(--nd-text-3)' }} />
                    </button>
                  )}
                </div>
                <div className="nd-tabs" role="group" aria-label="Note layout">
                  <button aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="Grid view" title="Grid view">
                    <LayoutGrid size={12} />
                  </button>
                  <button aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label="List view" title="List view">
                    <List size={12} />
                  </button>
                </div>
              </div>
            </div>

            {loading && active.length === 0 ? (
              <div className="nk-continue-grid">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="nk-note" aria-hidden><div className="nk-note-paper" style={{ opacity: .5 }} /></div>
                ))}
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="nk-empty">
                {active.length === 0 && !noteQuery
                  ? <EmptyPaper size={96} className="nk-empty-art" label="A blank page with a compass star and a pencil" />
                  : <SparkNote size={60} className="nk-empty-art" />}
                <div className="nk-empty-copy">
                  <div className="nk-empty-title">
                    {noteQuery
                      ? `Nothing matches “${noteQuery}”`
                      : active.length === 0
                        ? 'Your first page is waiting'
                        : `Nothing in ${NOTES_TABS.find((t) => t.id === tab)?.label} yet`}
                  </div>
                  <div className="nk-empty-sub">
                    {noteQuery
                      ? 'Try a different word, or clear the search to see everything.'
                      : active.length === 0
                        ? 'Notes save automatically to your workspace as you write. Start blank or borrow a template.'
                        : tab === 'pinned' ? 'Pin a note from its ⋯ menu to keep it at the top of this list.'
                        : tab === 'favorites' ? 'Star a note to find it here instantly.'
                        : tab === 'quick' ? 'Use Quick note for instant, timestamped captures.'
                        : 'Try another filter, or start something new.'}
                  </div>
                  <div className="nk-empty-actions">
                    <button className="nd-b nd-b--primary nd-b--sm" onClick={() => openNew()}>
                      <PenLine size={13} /> Start writing
                    </button>
                    {active.length === 0 && (
                      <button className="nd-b nd-b--secondary nd-b--sm" onClick={() => navigate('/templates')}>
                        <LayoutTemplate size={13} /> Browse templates
                      </button>
                    )}
                    {noteQuery && (
                      <button className="nd-b nd-b--ghost nd-b--sm" onClick={() => setNoteQuery('')}>Clear search</button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className={view === 'grid' ? 'nk-continue-grid' : 'nk-continue-list'}>
                {/* The lead note goes first so it lands top-left, then the
                    create tile, then the reference notes. */}
                {leadId &&
                  shownNotes
                    .filter((n) => n.id === leadId)
                    .map((n) => (
                      <HomeNoteItem
                        key={n.id}
                        note={n}
                        lead
                        fav={isFav(n.id)}
                        pinned={isPinned(n.id)}
                        onOpen={() => openNote(n)}
                        onTogglePin={() => togglePinned(n.id)}
                        onToggleFav={() => toggleFav(n.id)}
                        onTrash={() => trashNote(n)}
                      />
                    ))}
                {view === 'grid' && <CreateTile onClick={() => openNew()} />}
                {shownNotes
                  .filter((n) => n.id !== leadId)
                  .map((n) => (
                    <HomeNoteItem
                      key={n.id}
                      note={n}
                      list={view === 'list'}
                      fav={isFav(n.id)}
                      pinned={isPinned(n.id)}
                      onOpen={() => openNote(n)}
                      onTogglePin={() => togglePinned(n.id)}
                      onToggleFav={() => toggleFav(n.id)}
                      onTrash={() => trashNote(n)}
                    />
                  ))}
                {filteredNotes.length > shownNotes.length && (
                  <button className="nd-b nd-b--ghost nd-b--sm justify-center" onClick={() => navigate('/notebooks')}>
                    All {filteredNotes.length} notes <ChevronRight size={13} />
                  </button>
                )}
              </div>
            )}
          </section>

          {/* ---------- analytics (one title, adaptive) ---------- */}
          <section aria-label="Analytics" className="nd-anim nd-anim-4">
            <Suspense
              fallback={
                <div className="nd-card p-5" aria-busy="true" aria-live="polite">
                  <div className="nk-sk nk-sk--title" />
                  <div className="nk-sk nk-sk--chart" />
                  <span className="sr-only">Loading analytics…</span>
                </div>
              }
            >
              <AnalyticsPanel notes={active} />
            </Suspense>
          </section>

          {/* ---------- on this day (real calendar data when available) ---------- */}
          {dayNotes.length > 0 && (
            <section aria-label="On this day" className="nd-anim nd-anim-5">
              <div className="nk-head">
                <h2>On this day</h2>
                <span className="nk-head-meta">{dayNotes.length}</span>
                <div className="nk-head-tools">
                  <button className="nd-b nd-b--ghost nd-b--sm" onClick={() => navigate('/calendar')}>
                    Calendar <ChevronRight size={12} />
                  </button>
                </div>
              </div>
              <div className="nk-continue-list">
                {dayNotes.slice(0, 4).map((n) => (
                  <button key={n.id} className="nk-note-row" onClick={() => navigate('/calendar')}>
                    <NotebookPen size={14} style={{ color: 'var(--nd-text-3)' }} />
                    <span className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--nd-text)' }}>{n.title}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* ==================== RAIL ==================== */}
        <aside className="nk-rail" aria-label="Today">
          <RightRail notes={active} />
        </aside>
      </div>

      {/* ---------- New Task modal ---------- */}
      {taskModalOpen && (
        <div className="nd-modal-back" onClick={() => setTaskModalOpen(false)}>
          <div className="nd-modal" role="dialog" aria-modal="true" aria-label="New task" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-1">
              <CheckSquare size={16} style={{ color: 'var(--nd-primary)' }} />
              <h3 className="text-[15px] font-bold" style={{ color: 'var(--nd-text)' }}>New task</h3>
            </div>
            <p className="text-[12px] mb-4" style={{ color: 'var(--nd-text-3)' }}>
              Appears on Home, Tasks and your calendar for the date you pick.
            </p>
            <input
              ref={taskTitleRef}
              className="nd-field"
              placeholder="What needs doing?"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitNewTask(); if (e.key === 'Escape') setTaskModalOpen(false); }}
              aria-label="Task title"
            />
            <div className="mt-3.5">
              <div className="nd-eyebrow mb-1.5">Category</div>
              <div className="flex gap-1.5 flex-wrap" role="radiogroup" aria-label="Task category">
                {TASK_TAGS.map((t) => (
                  <button
                    key={t.name}
                    role="radio"
                    aria-checked={taskTag === t.name}
                    className={cn('nd-b nd-b--secondary nd-b--xs', taskTag === t.name && 'is-on')}
                    style={taskTag === t.name ? { background: t.color, borderColor: t.color, color: '#fff' } : undefined}
                    onClick={() => setTaskTag(t.name)}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3.5">
              <div>
                <div className="nd-eyebrow mb-1.5">Date</div>
                <input type="date" className="nd-field" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} aria-label="Task date" />
              </div>
              <div>
                <div className="nd-eyebrow mb-1.5">Time (optional)</div>
                <input type="time" className="nd-field" value={taskTime} onChange={(e) => setTaskTime(e.target.value)} aria-label="Task time" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button className="nd-b nd-b--ghost" onClick={() => setTaskModalOpen(false)}>Cancel</button>
              <button className="nd-b nd-b--primary" onClick={submitNewTask} disabled={!taskTitle.trim()}>
                <Check size={14} /> Add task
              </button>
            </div>
          </div>
        </div>
      )}
    </DesktopShell>
  );
};

// ---------------------------------------------------------------
// Create tile — dashed, compact, part of the same grid
// ---------------------------------------------------------------
const CreateTile: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button className="nk-note justify-center items-center !min-h-[150px]" onClick={onClick} aria-label="Create a new note">
    <span className="nd-create-tile !border-0 !bg-transparent !min-h-0">
      <span className="nd-create-plus"><Plus size={16} /></span>
      <span>New note</span>
    </span>
  </button>
);

// ---------------------------------------------------------------
// Note item (grid card / list row) with a real kebab menu
// ---------------------------------------------------------------
const HomeNoteItem: React.FC<{
  note: DNote;
  list?: boolean;
  lead?: boolean;
  fav: boolean;
  pinned: boolean;
  onOpen: (n: DNote) => void;
  onTogglePin: () => void;
  onToggleFav: () => void;
  onTrash: () => void;
}> = ({ note, list, lead, fav, pinned, onOpen, onTogglePin, onToggleFav, onTrash }) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const menu = menuOpen && (
    <>
      <div className="fixed inset-0 z-50" onClick={(e) => { e.stopPropagation(); setMenuOpen(false); }} />
      <div className="nd-menu" style={{ position: 'absolute', right: 6, top: 34, zIndex: 60, minWidth: 172 }}>
        <button onClick={() => { onTogglePin(); setMenuOpen(false); }}>
          <Pin size={13} /> {pinned ? 'Unpin from top' : 'Pin to top'}
        </button>
        <button onClick={() => { onToggleFav(); setMenuOpen(false); }}>
          <Star size={13} /> {fav ? 'Remove star' : 'Star note'}
        </button>
        <button className="nd-danger" onClick={() => { onTrash(); setMenuOpen(false); }}>
          <X size={13} /> Move to trash
        </button>
      </div>
    </>
  );

  if (list) {
    return (
      <div className="relative">
        <button className="nk-note-row w-full" onClick={() => onOpen(note)} title={note.title}>
          <NotebookPen size={14} style={{ color: 'var(--nd-text-3)' }} className="flex-none" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-[12.5px] font-semibold" style={{ color: 'var(--nd-text)' }}>{note.title}</span>
              {pinned && <Pin size={10} style={{ color: 'var(--nd-primary)' }} />}
              {fav && <Star size={10} fill="var(--nd-warning)" style={{ color: 'var(--nd-warning)' }} />}
            </span>
            <span className="block text-[10.5px] truncate" style={{ color: 'var(--nd-text-3)' }}>
              {timeAgo(note.updatedAt)}{note.folder ? ` · ${note.folder}` : ''}
            </span>
          </span>
          <button
            className="nd-b nd-b--icon nd-b--xs flex-none"
            aria-label={`Options for ${note.title}`}
            aria-expanded={menuOpen}
            onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
          >
            <MoreHorizontal size={13} />
          </button>
        </button>
        {menu}
      </div>
    );
  }

  if (lead) {
    // Horizontal: the paper preview is the same size as a note thumbnail was,
    // but it sits beside the title and an honest "Open note" button, so the
    // card reads as a document you are about to pick up rather than a tile
    // with a caption under it. The whole card opens the note; the button is a
    // visible affordance for the same action, not a second one.
    return (
      <div className="nk-note nk-note--lead" role="group">
        <button
          className="nk-lead-open"
          onClick={() => onOpen(note)}
          title={note.title}
          aria-label={`Continue ${note.title}`}
        >
          <span className="nk-lead-paper">
            <PaperPreview title={note.title} preview={note.preview} cover={note.cover} height={186} idSeed={note.id} />
          </span>
          <span className="nk-lead-body">
            <span className="nk-lead-kicker">Pick up where you left off</span>
            <span className="nk-lead-title">
              <span className="nk-lead-mark">{note.title}</span>
              {pinned && <Pin size={12} className="flex-none" style={{ color: 'var(--nd-primary)' }} />}
              {fav && <Star size={12} className="flex-none" fill="var(--nd-warning)" style={{ color: 'var(--nd-warning)' }} />}
            </span>
            <span className="nk-lead-sub">
              Edited {timeAgo(note.updatedAt)}{note.folder ? ` · ${note.folder}` : ''}
            </span>
            {note.preview && <span className="nk-lead-preview">{note.preview}</span>}
            <span className="nk-lead-cta">Open note <ChevronRight size={14} /></span>
          </span>
        </button>
        <button
          className="nk-note-kebab"
          aria-label={`Options for ${note.title}`}
          aria-expanded={menuOpen}
          onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
        >
          <MoreHorizontal size={13} />
        </button>
        {menu}
      </div>
    );
  }

  return (
    <div className="nk-note" role="group">
      <button
        className="text-left w-full"
        onClick={() => onOpen(note)}
        title={note.title}
        aria-label={`Open ${note.title}`}
      >
        <div className="nk-note-paper">
          <PaperPreview title={note.title} preview={note.preview} cover={note.cover} height={92} idSeed={note.id} />
        </div>
        <div className="nk-note-meta">
          <div className="nk-note-title">
            <span className="truncate">{note.title}</span>
            {pinned && <Pin size={10} className="flex-none" style={{ color: 'var(--nd-primary)' }} />}
            {fav && <Star size={10} className="flex-none" fill="var(--nd-warning)" style={{ color: 'var(--nd-warning)' }} />}
          </div>
          <div className="nk-note-sub">
            <span>{timeAgo(note.updatedAt)}{note.folder ? ` · ${note.folder}` : ''}</span>
          </div>
        </div>
      </button>
      <button
        className="nk-note-kebab"
        aria-label={`Options for ${note.title}`}
        aria-expanded={menuOpen}
        onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
      >
        <MoreHorizontal size={13} />
      </button>
      {menu}
    </div>
  );
};

export default DesktopHome;
