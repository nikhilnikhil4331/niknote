// ============================================================
// Shared money state for desktop surfaces.
//
// MoneyTracker.tsx (the mobile/legacy screen) reads and writes
// `niknote.money.v1.local` through `ownerScopedStorageKey`, with the
// shape { txs, goals, bills, currency, budget }. DesktopMoney needs
// the same records, so the loading/normalising half lives here —
// one shape, one key, no second source of truth.
//
// Local storage remains the durable offline cache; signed-in accounts also
// restore and upload through the same Supabase tables used by MoneyTracker.
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { syncLocalMoneyToCloud } from '@/lib/cloudSyncEngine';
import { ownerScopedStorageKey } from '@/lib/ownerScopedStorage';
import { toDay } from '@/lib/trackers';

export const LOCAL_MONEY_KEY = 'niknote.money.v1.local';

export type MoneyTx = {
  id: string;
  kind: string;
  amount: number;
  category: string;
  note: string;
  occurred_on: string;
  account: string;
  to_account: string | null;
};

export type MoneyGoal = { id: string; name: string; target: number; saved: number };
export type MoneyBill = { id: string; name: string; amount: number; due_day: number; last_paid_month: string | null };

export type MoneyState = {
  txs: MoneyTx[];
  goals: MoneyGoal[];
  bills: MoneyBill[];
  currency: string;
  budget: number;
};

export const emptyMoney = (): MoneyState => ({ txs: [], goals: [], bills: [], currency: 'INR', budget: 0 });

export function readMoney(storageKey: string): MoneyState {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return emptyMoney();
    const p = JSON.parse(raw);
    return {
      txs: Array.isArray(p.txs) ? p.txs : [],
      goals: Array.isArray(p.goals) ? p.goals : [],
      bills: Array.isArray(p.bills) ? p.bills : [],
      currency: typeof p.currency === 'string' ? p.currency : 'INR',
      budget: Number(p.budget) || 0,
    };
  } catch {
    return emptyMoney();
  }
}

export function writeMoney(storageKey: string, state: MoneyState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    /* quota — the UI keeps its in-memory copy */
  }
}

export const moneyId = () => `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/**
 * Desktop money store. Reads once on mount from the owner-scoped key so a
 * signed-in user and a guest see their own records, and writes back on every
 * mutation so the mobile screen picks the change up immediately.
 */
export function useMoneyStore() {
  const { user, loading: authLoading } = useAuth();
  const isLocalOnly = !user || String(user.id || '').startsWith('local-guest-');
  const storageKey = ownerScopedStorageKey(LOCAL_MONEY_KEY, isLocalOnly ? undefined : user?.id);

  const [state, setState] = useState<MoneyState>(() => readMoney(storageKey));
  const [loadedKey, setLoadedKey] = useState(storageKey);
  const dirtyRef = useRef(0);
  const ownerId = isLocalOnly ? null : user?.id ?? null;

  // Account switches must never show the previous owner's rupees.
  if (loadedKey !== storageKey) {
    setLoadedKey(storageKey);
    setState(readMoney(storageKey));
    dirtyRef.current = 0;
  }

  const mutate = useCallback(
    (fn: (s: MoneyState) => MoneyState) => {
      dirtyRef.current += 1;
      setState((prev) => {
        const next = fn(prev);
        writeMoney(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  // Pull the signed-in owner's current records and preserve unsynced local_* rows.
  // First upload the offline queue so it is represented by canonical cloud IDs,
  // then merge in the server snapshot. The revision guard prevents a slow fetch
  // from replacing edits made while it was in flight.
  useEffect(() => {
    if (authLoading || !ownerId) return;
    let cancelled = false;
    const revision = dirtyRef.current;
    const restore = async () => {
      try {
        const [txResult, goalResult, billResult, settingsResult] = await Promise.all([
          supabase.from('money_transactions').select('*').eq('user_id', ownerId).order('occurred_on', { ascending: false }),
          supabase.from('money_goals').select('*').eq('user_id', ownerId),
          supabase.from('bill_reminders').select('*').eq('user_id', ownerId).order('due_day'),
          supabase.from('tracker_settings').select('currency,monthly_budget').eq('user_id', ownerId).maybeSingle(),
        ]);
        if ([txResult.error, goalResult.error, billResult.error, settingsResult.error].some(Boolean)) return;
        if (cancelled || dirtyRef.current !== revision) return;
        const local = readMoney(storageKey);
        const pendingTxs = local.txs.filter((tx) => String(tx.id).startsWith('local_'));
        const pendingGoals = local.goals.filter((goal) => String(goal.id).startsWith('local_'));
        const pendingBills = local.bills.filter((bill) => String(bill.id).startsWith('local_'));
        const cloudState: MoneyState = {
          txs: [...pendingTxs, ...(txResult.data ?? []).map((tx: any) => ({ ...tx, amount: Number(tx.amount) }))],
          goals: [...pendingGoals, ...(goalResult.data ?? []).map((goal: any) => ({ ...goal, target: Number(goal.target), saved: Number(goal.saved) }))],
          bills: [...pendingBills, ...(billResult.data ?? []).map((bill: any) => ({ ...bill, amount: Number(bill.amount) }))],
          currency: settingsResult.data?.currency || local.currency || 'INR',
          budget: Number(settingsResult.data?.monthly_budget ?? local.budget) || 0,
        };
        writeMoney(storageKey, cloudState);
        try { await syncLocalMoneyToCloud(ownerId); } catch { /* keep failed rows queued locally */ }
        if (cancelled || dirtyRef.current !== revision) return;
        const restoredState = readMoney(storageKey);
        setState(restoredState);
      } catch {
        // Keep the local cache usable when the network is down; the queue is
        // retried on the next mount, focus, or online event.
      }
    };
    void restore();
    return () => { cancelled = true; };
  }, [authLoading, ownerId, storageKey]);

  // Retry uploads after local edits and when connectivity returns. The shared
  // cloud helper only removes/replaces queue entries after confirmed success.
  useEffect(() => {
    if (!ownerId || authLoading) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pull = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const [txResult, goalResult, billResult, settingsResult] = await Promise.all([
          supabase.from('money_transactions').select('*').eq('user_id', ownerId).order('occurred_on', { ascending: false }),
          supabase.from('money_goals').select('*').eq('user_id', ownerId),
          supabase.from('bill_reminders').select('*').eq('user_id', ownerId).order('due_day'),
          supabase.from('tracker_settings').select('currency,monthly_budget').eq('user_id', ownerId).maybeSingle(),
        ]);
        if ([txResult.error, goalResult.error, billResult.error, settingsResult.error].some(Boolean)) return;
        const local = readMoney(storageKey);
        const next: MoneyState = {
          txs: [...local.txs.filter((tx) => String(tx.id).startsWith('local_')), ...(txResult.data ?? []).map((tx: any) => ({ ...tx, amount: Number(tx.amount) }))],
          goals: [...local.goals.filter((goal) => String(goal.id).startsWith('local_')), ...(goalResult.data ?? []).map((goal: any) => ({ ...goal, target: Number(goal.target), saved: Number(goal.saved) }))],
          bills: [...local.bills.filter((bill) => String(bill.id).startsWith('local_')), ...(billResult.data ?? []).map((bill: any) => ({ ...bill, amount: Number(bill.amount) }))],
          currency: settingsResult.data?.currency || local.currency || 'INR',
          budget: Number(settingsResult.data?.monthly_budget ?? local.budget) || 0,
        };
        writeMoney(storageKey, next);
        setState((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
      } catch { /* the owner-scoped cache remains available offline */ }
    };
    const upload = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void syncLocalMoneyToCloud(ownerId).then(async () => {
        if (!loadedKey || loadedKey !== storageKey) return;
        const syncedState = readMoney(storageKey);
        setState((current) => {
          if (dirtyRef.current > 0 && [...current.txs, ...current.goals, ...current.bills].some((row) => String(row.id).startsWith('local_'))) return current;
          return JSON.stringify(current) === JSON.stringify(syncedState) ? current : syncedState;
        });
        await pull();
      }).catch(() => { /* retained in local queue for a future retry */ });
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(upload, 1200);
    };
    schedule();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void pull();
    };
    const poll = window.setInterval(() => void pull(), 60_000);
    window.addEventListener('online', upload);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener('online', upload);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [authLoading, ownerId, state, storageKey, loadedKey]);

  const addTx = useCallback(
    (tx: Omit<MoneyTx, 'id'>) => mutate((s) => ({ ...s, txs: [{ ...tx, id: moneyId() }, ...s.txs] })),
    [mutate],
  );
  const removeTx = useCallback((id: string) => {
    mutate((s) => ({ ...s, txs: s.txs.filter((t) => t.id !== id) }));
    if (ownerId && !String(id).startsWith('local_')) {
      void supabase.from('money_transactions').delete().eq('id', id).eq('user_id', ownerId);
    }
  }, [mutate, ownerId]);
  const setBudget = useCallback((budget: number) => {
    mutate((s) => ({ ...s, budget }));
  }, [mutate]);
  const addGoal = useCallback(
    (name: string, target: number) => mutate((s) => ({ ...s, goals: [...s.goals, { id: moneyId(), name, target, saved: 0 }] })),
    [mutate],
  );
  const addBill = useCallback((name: string, amount: number, due_day: number) => {
    mutate((s) => ({ ...s, bills: [...s.bills, { id: moneyId(), name, amount, due_day, last_paid_month: null }].sort((a, b) => a.due_day - b.due_day) }));
  }, [mutate]);
  const updateBill = useCallback((id: string, patch: Partial<Omit<MoneyBill, 'id'>>) => {
    mutate((s) => ({ ...s, bills: s.bills.map((bill) => bill.id === id ? { ...bill, ...patch } : bill) }));
    if (ownerId && !String(id).startsWith('local_')) {
      void supabase.from('bill_reminders').update(patch).eq('id', id).eq('user_id', ownerId);
    }
  }, [mutate, ownerId]);
  const removeBill = useCallback((id: string) => {
    mutate((s) => ({ ...s, bills: s.bills.filter((bill) => bill.id !== id) }));
    if (ownerId && !String(id).startsWith('local_')) {
      void supabase.from('bill_reminders').delete().eq('id', id).eq('user_id', ownerId);
    }
  }, [mutate, ownerId]);
  const addToGoal = useCallback(
    (id: string, amount: number) => {
      const goal = state.goals.find((item) => item.id === id);
      const saved = Math.max(0, (goal?.saved ?? 0) + amount);
      mutate((s) => ({
        ...s,
        goals: s.goals.map((g) => (g.id === id ? { ...g, saved } : g)),
      }));
      if (ownerId && goal && !String(id).startsWith('local_')) {
        void supabase.from('money_goals').update({ saved, updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', ownerId);
      }
    },
    [mutate, ownerId, state.goals],
  );

  const today = toDay(new Date());
  const thisMonth = today.slice(0, 7);
  const summary = useMemo(() => {
    const income = state.txs.filter((t) => t.kind === 'income').reduce((a, t) => a + Number(t.amount || 0), 0);
    const expense = state.txs.filter((t) => t.kind === 'expense').reduce((a, t) => a + Number(t.amount || 0), 0);
    const month = state.txs.filter((t) => (t.occurred_on || '').slice(0, 7) === thisMonth);
    const monthExpense = month.filter((t) => t.kind === 'expense').reduce((a, t) => a + Number(t.amount || 0), 0);
    const monthIncome = month.filter((t) => t.kind === 'income').reduce((a, t) => a + Number(t.amount || 0), 0);
    return { income, expense, balance: income - expense, monthExpense, monthIncome };
  }, [state.txs, thisMonth]);

  return {
    ...state,
    isLocalOnly,
    authLoading,
    today,
    summary,
    addTx,
    removeTx,
    setBudget,
    addGoal,
    addToGoal,
    addBill,
    updateBill,
    removeBill,
  };
}
