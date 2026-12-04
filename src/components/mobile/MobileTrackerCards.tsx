import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, CalendarCheck, Wallet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { dailySpend, formatMoney, isScheduled, monthSummary, toDay } from '@/lib/trackers';
import { readState } from '@/lib/routineStore';
import { ownerScopedStorageKey } from '@/lib/ownerScopedStorage';
import { useHaptics } from '@/hooks/useHaptics';

function readLocalMoneySummary(ownerId?: string, now = new Date()): { money: ReturnType<typeof monthSummary>; currency: string; week: ReturnType<typeof dailySpend> } {
  try {
    const storageKey = ownerScopedStorageKey('niknote.money.v1.local', ownerId);
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { money: monthSummary([], now), currency: 'INR', week: dailySpend([], 7, now) };
    const parsed = JSON.parse(raw);
    const source = Array.isArray(parsed?.txs) ? parsed.txs : Array.isArray(parsed?.rows) ? parsed.rows : [];
    const rows: { kind: string; amount: number | string; occurred_on: string }[] = source;
    const currency = typeof parsed?.currency === 'string'
      ? parsed.currency
      : typeof parsed?.settings?.currency === 'string' ? parsed.settings.currency : 'INR';
    return { money: monthSummary(rows, now), currency, week: dailySpend(rows, 7, now) };
  } catch {
    return { money: monthSummary([], now), currency: 'INR', week: dailySpend([], 7, now) };
  }
}

function useTrackerSummary(userId?: string) {
  return useQuery({
    queryKey: ['mobile-tracker-summary', userId || 'local-device'],
    staleTime: 10_000,
    queryFn: async () => {
      if (!userId || userId.startsWith('local-guest-')) {
        return readLocalMoneySummary(userId, new Date());
      }
      const now = new Date();
      const monthStart = toDay(new Date(now.getFullYear(), now.getMonth(), 1));
      const [tx, settings] = await Promise.all([
        supabase.from('money_transactions').select('kind,amount,occurred_on').eq('user_id', userId).gte('occurred_on', monthStart).limit(2000),
        supabase.from('tracker_settings').select('currency').eq('user_id', userId).maybeSingle(),
      ]);
      if (tx.error) return readLocalMoneySummary(userId, now);
      return {
        money: monthSummary(tx.data ?? [], now),
        currency: settings.data?.currency ?? 'INR',
        week: dailySpend(tx.data ?? [], 7, now),
      };
    },
  });
}

/**
 * The Daily Tracker card opens the Niknote Habit app (`/habit`), which is
 * local-first. Read that same store so the card's numbers always match the
 * screen it opens — never a different (server) dataset.
 */
export function localHabitSummary(userId: string, now = new Date()) {
  const state = readState(userId);
  if (!state) return { habitsTotal: 0, habitsDone: 0 };
  const day = toDay(now);
  const scheduled = state.habits.filter(h => !h.archived && isScheduled(h.days, now));
  const done = scheduled.filter(h => (state.entries[`${h.id}|${day}`]?.v ?? 0) >= h.target).length;
  return { habitsTotal: scheduled.length, habitsDone: done };
}

export function MobileTrackerCards() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const { triggerHaptic } = useHaptics();
  const q = useTrackerSummary(user?.id);
  const d = q.data ?? (!user || user.id.startsWith('local-guest-') ? readLocalMoneySummary(user?.id) : undefined);
  const habitOwnerId = user?.id?.startsWith('local-guest-') ? 'anon' : user?.id || 'anon';
  const habits = localHabitSummary(habitOwnerId);
  const pct = habits.habitsTotal ? Math.round((habits.habitsDone / habits.habitsTotal) * 100) : 0;

  const value = (ready: string, empty: string) =>
    q.isLoading && !d ? null : d ? ready || empty : empty;

  // The week's spend, as drawn: seven bars, scaled to the busiest day. A day
  // with no spending is a 2px stub, never zero height, so the chart still reads
  // as a week rather than as a broken row.
  const week = d?.week ?? dailySpend([], 7);
  const peak = Math.max(...week.map(w => w.total), 1);
  const pctLabel = habits.habitsTotal ? Math.round((habits.habitsDone / habits.habitsTotal) * 100) : 0;

  const cards = [
    {
      to: '/money', label: 'Money spent', icon: Wallet, tone: 'money',
      sub: 'This week',
      main: value(d && (d.money.spent || d.money.income) ? formatMoney(d.money.spent, d.currency) : '', 'Nothing yet'),
      chart: (
        <span className="nn-tracker-chart" aria-hidden="true">
          {week.map((w) => (
            <i key={w.day} style={{ height: `${Math.max(6, (w.total / peak) * 100)}%` }} />
          ))}
        </span>
      ),
    },
    {
      to: '/habit', label: 'Habits completed', icon: CalendarCheck, tone: 'daily',
      sub: 'This week',
      main: habits.habitsTotal ? `${habits.habitsDone} of ${habits.habitsTotal}` : 'Start habits',
      chart: (
        <span
          className="nn-tracker-ring"
          role="img"
          aria-label={pctLabel ? `${pctLabel} percent of today's habits complete` : 'No habits scheduled today'}
          style={{ ['--nn-ring-pct' as string]: `${pctLabel}` }}
        >
          <b>{pctLabel}%</b>
        </span>
      ),
    },
  ];

  return (
    <section className="nn-trackers" aria-label="Trackers">
      {cards.map(({ to, label, icon: Icon, tone, main, sub, chart }) => (
        <motion.button key={to} type="button" whileTap={reduced ? undefined : { scale: 0.975 }}
          className={`nn-tracker nn-tracker-${tone}`} aria-label={`Open ${label}${main ? `: ${main}` : ''}`}
          onClick={() => { triggerHaptic('selection'); navigate(to); }}>
          <span className="nn-tracker-head">
            <span className="nn-tracker-icon"><Icon size={17} /></span>
            <span className="nn-tracker-label">{label}</span>
          </span>
          <small className="nn-tracker-sub">{sub}</small>
          {main === null
            ? <span className="nn-tracker-skel" aria-label="Loading" />
            : <span className="nn-tracker-value">{main}</span>}
          {chart}
        </motion.button>
      ))}
    </section>
  );
}
