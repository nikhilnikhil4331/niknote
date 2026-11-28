// ============================================================
// Shared money state for desktop surfaces.
//
// MoneyTracker.tsx (the mobile/legacy screen) reads and writes
// `niknote.money.v1.local` through `ownerScopedStorageKey`, with the
// shape { txs, goals, bills, currency, budget }. DesktopMoney needs
// the same records, so the loading/normalising half lives here —
// one shape, one key, no second source of truth.
//
// This deliberately does NOT talk to Supabase: desktop money is
// local-first, exactly like the guest path on mobile. Cloud sync
// still happens on the mobile screen when a real user is signed in.
// ============================================================

import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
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

  // Account switches must never show the previous owner's rupees.
  if (loadedKey !== storageKey) {
    setLoadedKey(storageKey);
    setState(readMoney(storageKey));
  }

  const mutate = useCallback(
    (fn: (s: MoneyState) => MoneyState) => {
      setState((prev) => {
        const next = fn(prev);
        writeMoney(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  const addTx = useCallback(
    (tx: Omit<MoneyTx, 'id'>) => mutate((s) => ({ ...s, txs: [{ ...tx, id: moneyId() }, ...s.txs] })),
    [mutate],
  );
  const removeTx = useCallback((id: string) => mutate((s) => ({ ...s, txs: s.txs.filter((t) => t.id !== id) })), [mutate]);
  const setBudget = useCallback((budget: number) => mutate((s) => ({ ...s, budget })), [mutate]);
  const addGoal = useCallback(
    (name: string, target: number) => mutate((s) => ({ ...s, goals: [...s.goals, { id: moneyId(), name, target, saved: 0 }] })),
    [mutate],
  );
  const addToGoal = useCallback(
    (id: string, amount: number) =>
      mutate((s) => ({
        ...s,
        goals: s.goals.map((g) => (g.id === id ? { ...g, saved: Math.max(0, g.saved + amount) } : g)),
      })),
    [mutate],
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
  };
}
