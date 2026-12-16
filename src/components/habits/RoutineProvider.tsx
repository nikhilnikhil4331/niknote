import { ReactNode, SetStateAction, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useAuth } from '@/contexts/AuthContext';
import { haptic } from '@/hooks/useHaptics';
import { toDay, entryKey, unlockedAchievements, ACHIEVEMENTS, type FocusModeId } from '@/lib/trackers';
import { hasSavedState, loadState, saveState, stateKey, uid, type Entry, type Habit, type RoutineState, type Todo } from '@/lib/routineStore';
import { readGuestPromotionIntent } from '@/lib/ownerScopedStorage';
import { buildHabitReminderSchedule } from '@/lib/habitReminderSchedule';

type Routine = {
  state: RoutineState;
  today: string;
  activeHabits: Habit[];
  syncBusy: boolean;
  syncMsg: string | null;
  setOnboarded: (v: boolean) => void;
  setTheme: (t: 'light' | 'dark') => void;
  setNotifications: (v: boolean) => void;
  addHabit: (h: Omit<Habit, 'id' | 'createdAt' | 'archived'>) => Habit;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  setEntry: (habit: Habit, day: string, v: number) => void;
  bump: (habit: Habit, delta: number, day?: string) => void;
  /** Complete a habit for the day, or reopen it when already complete. */
  toggleHabitDone: (habit: Habit, day?: string) => void;
  setSleepTime: (day: string, k: 'bed' | 'wake', value: string) => void;
  addTodo: (title: string, priority: Todo['priority']) => void;
  toggleTodo: (id: string) => void;
  deleteTodo: (id: string) => void;
  addFocusSession: () => void;
  setFocusMode: (m: FocusModeId) => void;
  setCustom: (focus: number, brk: number) => void;
  exportData: () => void;
  syncNow: () => Promise<void>;
};

const Ctx = createContext<Routine | null>(null);
export const useRoutine = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useRoutine outside RoutineProvider');
  return ctx;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));


/** Fetch legacy /routine Supabase data and shape it into a local state (names map to types). */
async function restoreFromSupabase(userId: string, now = new Date()): Promise<RoutineState | null> {
  try {
    const from = new Date(); from.setDate(from.getDate() - 60);
    // Timeout guard: on dead/flaky networks this fetch used to hang forever,
    // which left first-time users staring at the sample seed with no restore.
    const timeout = new Promise<null>(res => setTimeout(() => res(null), 12000));
    const fetched = await Promise.race([
      Promise.all([
        supabase.from('habits').select('id,name,emoji,days,archived,created_at').eq('user_id', userId).order('created_at'),
        supabase.from('habit_checks').select('habit_id,day').eq('user_id', userId).gte('day', toDay(from)),
      ]),
      timeout,
    ]);
    if (!fetched) return null; // timed out — local state stays in charge
    const [h, c] = fetched;
    if (h.error || !h.data?.length) return null;
    const typeOf = (name: string): Habit['type'] => /water|hydrat/i.test(name) ? 'water' : /sleep/i.test(name) ? 'sleep' : /exerc|gym|run|walk|yoga|workout/i.test(name) ? 'minutes' : 'times';
    const habits: Habit[] = h.data.map((r: any, i: number) => {
      const t = typeOf(r.name);
      return {
        id: r.id, name: r.name,
        category: 'other', icon: r.emoji || '✅', color: ['#8b5cf6', '#ec4899', '#0ea5e9', '#22c55e'][i % 4],
        type: t, target: t === 'water' ? 8 : t === 'sleep' ? 8 : t === 'minutes' ? 30 : 1,
        days: Array.isArray(r.days) && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6],
        reminderOn: false, reminders: [], createdAt: r.created_at || toDay(now), archived: r.archived === true,
      };
    });
    const entries: Record<string, Entry> = {};
    for (const r of c.data ?? []) {
      const target = habits.find(hh => hh.id === r.habit_id)?.target ?? 1;
      entries[entryKey(r.habit_id, r.day)] = { v: target };
    }
    const active = habits.filter(x => !x.archived);
    const state: RoutineState = {
      version: 1, onboarded: false, theme: 'light', notifications: true,
      habits, entries, sleepTimes: {}, todos: [], focus: {},
      focusMode: 'pomodoro', customFocus: 25, customBreak: 5,
      unlocked: unlockedAchievements({
        habits: active.map(x => ({ id: x.id, name: x.name, type: x.type, target: x.target, days: x.days })),
        entries, focus: {}, today: toDay(now),
      }).map(a => a.id),
    };
    saveState(userId, state);
    return state;
  } catch {
    return null;
  }
}

export function RoutineProvider({ children }: { children: ReactNode }) {
  const { user, isGuest } = useAuth();
  const isOfflineGuest = Boolean(user?.id && String(user.id).startsWith('local-guest-'));
  const userId: string = user?.id && !isOfflineGuest ? user.id : 'anon';
  const reduced = useReducedMotion();
  const [storedState, setStoredState] = useState<{ ownerId: string; value: RoutineState }>(() => ({
    ownerId: userId,
    value: loadState(userId, new Date(), false),
  }));
  // Resolve the new owner's cache during render so account switches never show
  // the previous user's habits, even for the frame before effects run.
  const state = storedState.ownerId === userId ? storedState.value : loadState(userId, new Date(), false);
  const setState = useCallback((next: SetStateAction<RoutineState>) => {
    setStoredState((current) => {
      const previous = current.ownerId === userId ? current.value : loadState(userId, new Date(), false);
      const value = typeof next === 'function'
        ? (next as (state: RoutineState) => RoutineState)(previous)
        : next;
      return { ownerId: userId, value };
    });
  }, [userId]);
  const [restored, setRestored] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  /**
   * One user action should produce at most one celebration: a completion burst and
   * an achievement unlock can land in the same tick, so the later one stays quiet.
   */
  const lastBurstRef = useRef(0);
  const celebrate = useCallback((opts: Parameters<typeof confetti>[0]) => {
    const at = Date.now();
    if (at - lastBurstRef.current < 450) return;
    lastBurstRef.current = at;
    confetti(opts);
  }, []);
  // Bumped by every user action — the cloud restore must never clobber changes
  // the user already made while the (slow) fetch was in flight.
  const dirtyRef = useRef(0);

  // Anonymous habit data moves only during a marked offline-guest promotion.
  // A normal sign-in from the anonymous/device screen must not adopt that cache.
  const prevUserIdRef = useRef(userId);
  const prevAuthUserIdRef = useRef(user?.id || null);
  useEffect(() => {
    const prevAuthUserId = prevAuthUserIdRef.current;
    const promotion = readGuestPromotionIntent();
    if (
      prevUserIdRef.current === 'anon' &&
      userId !== 'anon' &&
      Boolean(isGuest) &&
      prevAuthUserId?.startsWith('local-guest-') &&
      promotion?.fromOwnerId === prevAuthUserId &&
      !hasSavedState(userId)
    ) {
      try {
        const anonRaw = localStorage.getItem(stateKey('anon'));
        if (anonRaw) {
          const parsed = JSON.parse(anonRaw) as RoutineState;
          if (parsed && parsed.version === 1 && Array.isArray(parsed.habits)) {
            localStorage.setItem(stateKey(userId), anonRaw);
          }
        }
      } catch {
        // Preserve the source anon key if validation or storage fails.
      }
    }
    prevUserIdRef.current = userId;
    prevAuthUserIdRef.current = user?.id || null;
  }, [userId, user?.id, isGuest]);

  // Load on account change. On a true first visit (no local data yet), offer to restore
  // legacy /routine cloud history in place of the sample seed.
  useEffect(() => {
    let active = true;
    const hadSaved = hasSavedState(userId);
    dirtyRef.current = 0;
    setState(loadState(userId, new Date(), false));
    setRestored(false);
    setSyncBusy(false);
    setSyncMsg(null);
    if (user && !isOfflineGuest) {
      restoreFromSupabase(userId).then(s => {
        if (!active) return;
        if (s && s.habits.length && dirtyRef.current === 0) {
          if (hadSaved) {
            // Cloud is authoritative for shared habits/check-ins, while local-only
            // entries survive a previous offline session until the quiet upload
            // confirms them. Keep the richer device-only routine fields too.
            const local = loadState(userId, new Date(), false);
            const cloudHabitIds = new Set(s.habits.map((habit) => habit.id));
            const merged: RoutineState = {
              ...s,
              ...local,
              habits: [...s.habits, ...local.habits.filter((habit) => !cloudHabitIds.has(habit.id))],
              entries: { ...local.entries, ...s.entries },
              todos: local.todos,
              sleepTimes: local.sleepTimes,
              focus: local.focus,
            };
            dirtyRef.current++;
            setState(merged);
          } else {
            setState(s);
            toast.success('Restored your habits from the cloud ☁️');
          }
        }
        setRestored(true);
      }).catch(() => {
        if (active) setRestored(true);
      });
    } else {
      setRestored(true);
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, user?.id]);

  // Persist only state that is tagged with the currently active owner. The
  // guard prevents a previous account's in-memory state being saved during a
  // switch, before the load effect commits the destination state.
  useEffect(() => {
    if (storedState.ownerId !== userId) return;
    if (restored) saveState(userId, state);
  }, [state, userId, restored, storedState.ownerId]);

  // Achievement unlock detection -> celebrate new ones once.
  const unlockedIds = useMemo(() => {
    const ctx = { habits: state.habits.map(h => ({ id: h.id, name: h.name, type: h.type, target: h.target, days: h.days })), entries: state.entries, focus: state.focus, today: toDay(new Date()) };
    return new Set(unlockedAchievements(ctx).map(a => a.id));
  }, [state.habits, state.entries, state.focus]);

  const celebrated = useRef<Set<string>>(new Set(state.unlocked));
  useEffect(() => {
    const fresh = [...unlockedIds].filter(id => !celebrated.current.has(id));
    if (!fresh.length) return;
    fresh.forEach(id => celebrated.current.add(id));
    setState(s => ({ ...s, unlocked: [...new Set([...s.unlocked, ...fresh])] }));
    const a = ACHIEVEMENTS.find(x => x.id === fresh[fresh.length - 1]);
    if (a) {
      if (!reduced) celebrate({ particleCount: 90, spread: 75, origin: { y: 0.7 }, colors: [a.color, '#fbbf24', '#ffffff'] });
      toast.success(`${a.icon} Achievement unlocked: ${a.name}!`);
    }
  }, [unlockedIds, reduced]);

  const [today, setToday] = useState(() => toDay(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setToday(toDay(new Date())), 60_000);
    const onFocus = () => setToday(toDay(new Date()));
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); };
  }, []);
  const activeHabits = useMemo(() => state.habits.filter(h => !h.archived), [state.habits]);

  // Native mobile builds maintain a rolling week of OS-level reminders. Replace
  // only IDs owned by this account, so other local notifications are untouched.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    const key = `niknote.habit-reminder-ids.v1:${userId}`;
    const refresh = async () => {
      let previousIds: number[] = [];
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(parsed)) previousIds = parsed.filter((id): id is number => Number.isInteger(id));
      } catch { /* a damaged reminder cache must not block the tracker */ }
      if (previousIds.length) {
        try { await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) }); } catch { /* OS may have cleared expired reminders */ }
      }
      if (cancelled || !state.notifications) {
        localStorage.removeItem(key);
        return;
      }
      try {
        const permission = await LocalNotifications.checkPermissions();
        if (permission.display !== 'granted' || cancelled) {
          localStorage.removeItem(key);
          return;
        }
        if (Capacitor.getPlatform() === 'android') {
          await LocalNotifications.createChannel({ id: 'habit-reminders', name: 'Habit reminders', description: 'Scheduled reminders for your routines', importance: 3 });
        }
        const candidates = buildHabitReminderSchedule(activeHabits, state.entries, userId, new Date(), 7);
        if (!candidates.length || cancelled) {
          localStorage.removeItem(key);
          return;
        }
        await LocalNotifications.schedule({
          notifications: candidates.map((item) => ({
            id: item.id,
            title: item.title,
            body: item.body,
            schedule: { at: item.at, allowWhileIdle: true },
            channelId: 'habit-reminders',
            extra: { habitId: item.habitId },
          })),
        });
        if (!cancelled) localStorage.setItem(key, JSON.stringify(candidates.map((item) => item.id)));
      } catch {
        // Offline habit data remains available; OS reminders can be retried when
        // the user changes a habit, returns to the app, or grants permission.
      }
    };
    void refresh();
    return () => { cancelled = true; };
  }, [activeHabits, state.entries, state.notifications, userId]);

  // On the web, reminders fire in-app while NikNote is open. Permission is
  // optional; a toast keeps the feature useful even when browser notifications
  // are unavailable or declined.
  useEffect(() => {
    if (Capacitor.isNativePlatform() || !state.notifications) return;
    const deliverDueReminders = () => {
      const now = new Date();
      const day = toDay(now);
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      for (const habit of activeHabits) {
        if (!habit.reminderOn || !habit.reminders.includes(time)) continue;
        if (!habit.days.length || !habit.days.includes(now.getDay())) {
          if (habit.days.length) continue;
        }
        if ((state.entries[`${habit.id}|${day}`]?.v ?? 0) >= habit.target) continue;
        const sentKey = `niknote.habit-reminder-sent.v1:${userId}:${habit.id}:${day}:${time}`;
        try {
          if (localStorage.getItem(sentKey)) continue;
          localStorage.setItem(sentKey, '1');
        } catch { /* still deliver once in this tick if storage is unavailable */ }
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('NikNote habit reminder', { body: `Time for ${habit.name}` });
        } else {
          toast.info(`Time for ${habit.name}`);
        }
      }
    };
    deliverDueReminders();
    const timer = window.setInterval(deliverDueReminders, 30_000);
    return () => window.clearInterval(timer);
  }, [activeHabits, state.entries, state.notifications, userId]);

  const mutate = useCallback((fn: (s: RoutineState) => RoutineState) => { dirtyRef.current++; setState(fn); }, []);


  const setOnboarded = useCallback((v: boolean) => mutate(s => ({ ...s, onboarded: v })), [mutate]);
  const setTheme = useCallback((t: 'light' | 'dark') => { haptic('selection'); mutate(s => ({ ...s, theme: t })); }, [mutate]);
  const setNotifications = useCallback(async (v: boolean) => {
    haptic('selection');
    if (v) {
      try {
        if (Capacitor.isNativePlatform()) {
          const current = await LocalNotifications.checkPermissions();
          if (current.display !== 'granted') await LocalNotifications.requestPermissions();
        } else if ('Notification' in window && Notification.permission === 'default') {
          await Notification.requestPermission();
        }
      } catch { /* reminders still work in-app if OS permission is unavailable */ }
    }
    mutate(s => ({ ...s, notifications: v }));
  }, [mutate]);

  const addHabit = useCallback((h: Omit<Habit, 'id' | 'createdAt' | 'archived'>): Habit => {
    const habit: Habit = { ...h, id: uid(), createdAt: new Date().toISOString().slice(0, 10), archived: false };
    mutate(s => ({ ...s, habits: [...s.habits, habit] }));
    return habit;
  }, [mutate]);

  const updateHabit = useCallback((id: string, patch: Partial<Habit>) => mutate(s => ({ ...s, habits: s.habits.map(h => h.id === id ? { ...h, ...patch } : h) })), [mutate]);

  const deleteHabit = useCallback((id: string) => {
    haptic('heavy');
    mutate(s => {
      const entries = { ...s.entries };
      Object.keys(entries).forEach(k => { if (k.startsWith(id + '|')) delete entries[k]; });
      return { ...s, habits: s.habits.filter(h => h.id !== id), entries };
    });
    toast.success('Habit deleted');
  }, [mutate]);

  const setEntry = useCallback((habit: Habit, day: string, v: number) => {
    const max = habit.type === 'water' ? habit.target * 2 : habit.type === 'sleep' ? 16 : habit.type === 'minutes' ? 600 : habit.target * 3;
    const next = clamp(Math.round(v * 10) / 10, 0, max);
    const key = entryKey(habit.id, day);
    mutate(s => {
      const prev = s.entries[key];
      const entry: Entry = { v: next, at: prev?.at ?? (next > 0 ? new Date().toISOString() : undefined) };
      return { ...s, entries: { ...s.entries, [key]: entry } };
    });
  }, [mutate]);

  const bump = useCallback((habit: Habit, delta: number, day?: string) => {
    const d = day ?? toDay(new Date());
    const key = entryKey(habit.id, d);
    const cur = stateRef.current.entries[key]?.v ?? 0;
    const next = clamp(Math.round((cur + delta) * 10) / 10, 0, habit.target * (habit.type === 'water' ? 2 : habit.type === 'times' ? 3 : 40));
    haptic(delta > 0 ? 'medium' : 'light');
    const was = cur >= habit.target;
    const is = next >= habit.target;
    if (delta > 0 && !was && is) {
      haptic('success');
      if (!reduced) celebrate({ particleCount: 50, spread: 55, origin: { y: 0.75 }, colors: [habit.color, '#ffffff'] });
      toast.success(`${habit.icon} ${habit.name} — goal reached!`);
    }
    setEntry(habit, d, next);
  }, [setEntry, reduced]);

  const toggleHabitDone = useCallback((habit: Habit, day?: string) => {
    const d = day ?? toDay(new Date());
    if (d > toDay(new Date())) {
      toast('That day hasn’t happened yet 🙂');
      return;
    }
    const cur = stateRef.current.entries[entryKey(habit.id, d)]?.v ?? 0;
    const wasDone = cur >= habit.target;
    haptic(wasDone ? 'light' : 'medium');
    if (wasDone) {
      setEntry(habit, d, 0);
      toast(`${habit.icon} ${habit.name} reopened`);
      return;
    }
    setEntry(habit, d, habit.target);
    haptic('success');
    if (!reduced) celebrate({ particleCount: 42, spread: 60, origin: { y: 0.72 }, colors: [habit.color, '#ec4899', '#ffffff'] });
    toast.success(`${habit.icon} ${habit.name} — done for the day`);
  }, [setEntry, reduced]);

  const setSleepTime = useCallback((day: string, k: 'bed' | 'wake', value: string) => {
    mutate(s => ({ ...s, sleepTimes: { ...s.sleepTimes, [day]: { ...s.sleepTimes[day], [k]: value } } }));
  }, [mutate]);

  const addTodo = useCallback((title: string, priority: Todo['priority']) => {
    if (!title.trim()) return;
    haptic('light');
    mutate(s => ({ ...s, todos: [...s.todos, { id: uid(), title: title.trim(), done: false, priority, position: s.todos.length }] }));
  }, [mutate]);
  const toggleTodo = useCallback((id: string) => {
    const t = stateRef.current.todos.find(x => x.id === id);
    haptic(t?.done ? 'light' : 'medium');
    mutate(s => ({ ...s, todos: s.todos.map(x => x.id === id ? { ...x, done: !x.done } : x) }));
  }, [mutate]);
  const deleteTodo = useCallback((id: string) => { haptic('light'); mutate(s => ({ ...s, todos: s.todos.filter(x => x.id !== id) })); }, [mutate]);

  const addFocusSession = useCallback(() => {
    const d = toDay(new Date());
    haptic('success');
    mutate(s => ({ ...s, focus: { ...s.focus, [d]: (s.focus[d] ?? 0) + 1 } }));
  }, [mutate]);
  const setFocusMode = useCallback((m: FocusModeId) => { haptic('selection'); mutate(s => ({ ...s, focusMode: m })); }, [mutate]);
  const setCustom = useCallback((focus: number, brk: number) => mutate(s => ({ ...s, customFocus: focus, customBreak: brk })), [mutate]);

  const exportData = useCallback(() => {
    try {
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...stateRef.current }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `niknote-habits-${toDay(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      haptic('success');
      toast.success('Habit data exported 📦');
    } catch {
      toast.error('Export failed');
    }
  }, []);

  // ── Cloud backup + optional quiet background sync ──
  const syncNow = useCallback(async (quiet = false) => {
    setSyncBusy(!quiet);
    setSyncMsg(null);
    try {
      const s = stateRef.current;
      const uid = (user as any)?.id;
      if (!uid || String(uid).startsWith('local-guest-')) {
        if (quiet) return;
        throw new Error('Not signed in — data stays on this device');
      }
      const habitsRes = await supabase.from('habits').upsert(
        s.habits.map(h => ({ id: h.id, user_id: uid, name: h.name, emoji: h.icon, block: 'morning', days: h.days, archived: h.archived } as any)),
        { onConflict: 'id' },
      );
      if (habitsRes.error) throw new Error(habitsRes.error.message);
      const checksRows = Object.entries(s.entries).filter(([, e]) => e.v > 0).map(([k]) => { const [habit_id, day] = k.split('|'); return { habit_id, user_id: uid, day } as any; }).slice(0, 400);
      const checksRes = checksRows.length
        ? await supabase.from('habit_checks').upsert(checksRows, { onConflict: 'habit_id,day' } as any)
        : { error: null } as any;
      if (checksRes.error) throw new Error(checksRes.error.message);
      const todosRows = s.todos.map(t => ({ id: t.id, user_id: uid, title: t.title, done: t.done, priority: t.priority, position: t.position } as any));
      const todosRes = todosRows.length
        ? await supabase.from('todos').upsert(todosRows, { onConflict: 'id' })
        : { error: null } as any;
      if (todosRes.error) throw new Error(todosRes.error.message);
      const wellness = Object.keys({ ...s.focus, ...s.entries }).length ? wellnessRows(s).map(r => ({ ...r, user_id: uid } as any)) : [];
      const wellnessRes = wellness.length
        ? await supabase.from('daily_wellness').upsert(wellness, { onConflict: 'user_id,day' })
        : { error: null } as any;
      if (wellnessRes.error) throw new Error(wellnessRes.error.message);
      const settingsRes = await supabase.from('tracker_settings').upsert({ user_id: uid, water_goal: s.habits.find(h => h.type === 'water' && !h.archived)?.target ?? 8 } as any, { onConflict: 'user_id' } as any);
      if (settingsRes.error) throw new Error(settingsRes.error.message);
      let delRes: any = { error: null };
      if (s.habits.length) {
        const quotedIds = s.habits.map(h => `"${String(h.id).replace(/"/g, '')}"`).join(',');
        delRes = await supabase.from('habits').delete().eq('user_id', uid).not('id', 'in', `(${quotedIds})` as any);
      }
      if (delRes?.error) throw new Error(delRes.error.message);
      setSyncMsg('synced');
      if (!quiet) {
        haptic('success');
        toast.success('Backed up to the cloud ☁️');
      }
    } catch (e) {
      if (!quiet) {
        setSyncMsg('failed');
        toast.error(`Sync failed — ${e instanceof Error ? e.message : 'offline'}`);
      }
    } finally {
      if (!quiet) setSyncBusy(false);
    }
  }, [user]);

  // Automatic quiet cloud sync 2.5s after user edits habits, water, sleep, todos, or focus
  const syncedRevisionRef = useRef(0);
  useEffect(() => {
    const uid = (user as any)?.id;
    if (!uid || String(uid).startsWith('local-guest-')) return;
    if (dirtyRef.current === 0 || dirtyRef.current === syncedRevisionRef.current) return;
    const rev = dirtyRef.current;
    const timer = window.setTimeout(() => {
      syncedRevisionRef.current = rev;
      void syncNow(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [state, user, syncNow]);

  const value: Routine = {
    state, today, activeHabits, syncBusy, syncMsg,
    setOnboarded, setTheme, setNotifications,
    addHabit, updateHabit, deleteHabit, setEntry, bump, toggleHabitDone, setSleepTime,
    addTodo, toggleTodo, deleteTodo,
    addFocusSession, setFocusMode, setCustom,
    exportData, syncNow,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <AnimatePresence>
        {syncBusy && (
          <motion.div className="absolute top-3 left-1/2 z-50 nnh-card px-4 py-2 text-xs font-semibold flex items-center gap-2"
            style={{ x: '-50%', background: 'var(--nnh-card)' }}
            initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
            <motion.span className="w-3 h-3 rounded-full border-2 border-[var(--nnh-purple)] border-t-transparent" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }} />
            Syncing to the cloud…
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}

/** Aggregate per-day wellness rows for the legacy daily_wellness table. */
function wellnessRows(s: RoutineState) {
  const water = s.habits.find(h => h.type === 'water' && !h.archived);
  const sleep = s.habits.find(h => h.type === 'sleep' && !h.archived);
  const exercise = s.habits.find(h => h.type === 'minutes' && !h.archived && /exerc|gym|run|walk|yoga|workout/i.test(h.name)) ?? s.habits.find(h => h.type === 'minutes' && !h.archived);
  const byDay: Record<string, { water: number; sleep: number; exercise: number }> = {};
  const row = (d: string) => (byDay[d] ??= { water: 0, sleep: 0, exercise: 0 });
  for (const [k, e] of Object.entries(s.entries)) {
    const [id, day] = k.split('|');
    const r = row(day);
    if (id === water?.id) r.water = Math.round(e.v);
    else if (id === sleep?.id) r.sleep = Math.round(e.v * 10) / 10;
    else if (id === exercise?.id) r.exercise = Math.round(e.v);
  }
  for (const [day, n] of Object.entries(s.focus)) row(day);
  return Object.entries(byDay).map(([day, r]) => ({
    day,
    water: r.water,
    sleep_hours: r.sleep,
    exercise_minutes: r.exercise,
    mood: '',
    pomodoros: s.focus[day] ?? 0,
  }));
}
