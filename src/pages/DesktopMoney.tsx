// ============================================================
// NikNote Desktop — Money Tracker
//
// The sidebar's "Money Tracker" entry used to navigate to /money,
// which renders the mobile tracker full screen (no shell, no
// breadcrumb). This is the desktop surface: same records, same
// localStorage shape (see useMoneyStore), no charts library — the
// month view is CSS bars, which keeps recharts off this route.
//
// Shared desktop + phone layout. This surface uses the same owner-scoped money store as the legacy tracker.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, TrendingDown, TrendingUp, Wallet, Target, ArrowRight, Download, CalendarClock, Check } from 'lucide-react';
import { DesktopShell } from '@/components/desktop/DesktopShell';
import { useMoneyStore } from '@/components/desktop/useMoneyStore';
import { EXPENSE_CATEGORIES, billStatus, toDay } from '@/lib/trackers';
import { moneyTransactionsToCsv } from '@/lib/moneyExport';
import { cn } from '@/lib/utils';

/** ₹ grouping without toLocaleString surprises across environments. */
function money(amount: number, currency = 'INR') {
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : `${currency} `;
  const rounded = Math.round(Math.abs(amount) * 100) / 100;
  const [whole, frac] = String(rounded).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${amount < 0 ? '−' : ''}${symbol}${grouped}${frac ? `.${frac}` : ''}`;
}

const catColor = (name: string) => EXPENSE_CATEGORIES.find((c) => c.name === name)?.color ?? '#68636c';

function AddTransaction({ onDone }: { onDone: () => void }) {
  const { addTx, today } = useMoneyStore();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [note, setNote] = useState('');
  const [account, setAccount] = useState('UPI');

  const submit = () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    addTx({
      kind,
      amount: n,
      category: kind === 'income' ? 'Income' : category,
      note: note.trim(),
      occurred_on: today,
      account,
      to_account: null,
    });
    onDone();
  };

  return (
    <div className="nd-card nk-money-new">
      <div className="nk-seg" role="group" aria-label="Transaction kind">
        <button type="button" className={cn('nk-seg-btn', kind === 'expense' && 'is-on')} onClick={() => setKind('expense')}>
          Expense
        </button>
        <button type="button" className={cn('nk-seg-btn', kind === 'income' && 'is-on')} onClick={() => setKind('income')}>
          Income
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          autoFocus
          className="nd-input !w-32"
          inputMode="decimal"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
            if (e.key === 'Escape') onDone();
          }}
        />
        {kind === 'expense' && (
          <select className="nd-select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
        )}
        <select className="nd-select" value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Account">
          {['Cash', 'UPI', 'Bank', 'Card'].map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <input
          className="nd-input flex-1 min-w-[140px]"
          placeholder="Note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="button" className="nd-btn-cta" onClick={submit}>Add</button>
        <button type="button" className="nd-btn-ghost" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

const DesktopMoney: React.FC = () => {
  const store = useMoneyStore();
  const { txs, goals, bills, currency, budget, summary, removeTx, addTx, addGoal, addToGoal, setBudget, addBill, updateBill, removeBill, today } = store;
  const [adding, setAdding] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('1');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [budgetDraft, setBudgetDraft] = useState('');

  useEffect(() => setBudgetDraft(budget > 0 ? String(budget) : ''), [budget]);

  const monthLabel = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  /** Last 30 days of spending, bucketed by day — CSS bars, no chart library. */
  const spark = useMemo(() => {
    const days: { day: string; total: number }[] = [];
    const base = new Date();
    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
      d.setDate(d.getDate() - i);
      const key = toDay(d);
      const total = txs
        .filter((t) => t.kind === 'expense' && t.occurred_on === key)
        .reduce((a, t) => a + Number(t.amount || 0), 0);
      days.push({ day: key, total });
    }
    return days;
  }, [txs]);

  const peak = Math.max(1, ...spark.map((s) => s.total));

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of txs) {
      if (t.kind !== 'expense' || (t.occurred_on || '').slice(0, 7) !== today.slice(0, 7)) continue;
      map.set(t.category, (map.get(t.category) ?? 0) + Number(t.amount || 0));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [txs, today]);

  const budgetLeft = budget > 0 ? budget - summary.monthExpense : null;
  const transactionCategories = useMemo(() => [...new Set(txs.map((tx) => tx.category).filter(Boolean))].sort(), [txs]);
  const matchingTransactions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...txs]
      .filter((tx) => kindFilter === 'all' || tx.kind === kindFilter)
      .filter((tx) => categoryFilter === 'all' || tx.category === categoryFilter)
      .filter((tx) => !term || `${tx.category} ${tx.note} ${tx.account}`.toLowerCase().includes(term))
      .sort((a, b) => (b.occurred_on || '').localeCompare(a.occurred_on || ''));
  }, [txs, search, kindFilter, categoryFilter]);
  const filteredRecent = matchingTransactions.slice(0, 50);

  const exportCsv = () => {
    const csv = moneyTransactionsToCsv(matchingTransactions);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `niknote-money-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const addBillNow = () => {
    const amount = Number(billAmount) || 0;
    const dueDay = Math.min(31, Math.max(1, Math.floor(Number(billDueDay) || 1)));
    if (!billName.trim()) return;
    addBill(billName.trim(), amount, dueDay);
    setBillName('');
    setBillAmount('');
  };

  const markBillPaid = (bill: (typeof bills)[number]) => {
    const month = today.slice(0, 7);
    updateBill(bill.id, { last_paid_month: month });
    if (bill.amount > 0) {
      addTx({ kind: 'expense', amount: bill.amount, category: 'Bills', note: bill.name, occurred_on: today, account: 'Bank', to_account: null });
    }
  };

  const addGoalNow = () => {
    const n = Number(goalTarget);
    if (!goalName.trim() || !Number.isFinite(n) || n <= 0) return;
    addGoal(goalName.trim(), n);
    setGoalName('');
    setGoalTarget('');
  };

  return (
    <DesktopShell counts={{ notes: 0, trash: 0 }}>
      <div className="mx-auto w-full max-w-[900px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <div className="nd-anim flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-start sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>Money Tracker</h1>
            <p className="mt-1 text-[13px]" style={{ color: 'var(--nd-text-2)' }}>
              {summary.balance === 0 && txs.length === 0
                ? 'No transactions yet — add one to see where the month goes.'
                : `${txs.length} transaction${txs.length === 1 ? '' : 's'} · ${monthLabel}`}
            </p>
          </div>
          <button type="button" className="nd-btn-cta w-full justify-center sm:w-auto" onClick={() => setAdding(true)}>
            <Plus size={15} /> New transaction
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 nd-anim nd-anim-1 sm:mt-6 sm:grid-cols-3">
          <div className="nd-card p-4">
            <Wallet size={16} style={{ color: 'var(--nd-text-3)' }} />
            <p className="mt-2 text-[22px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>{money(summary.balance, currency)}</p>
            <p className="text-[11.5px] font-medium uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>Balance</p>
          </div>
          <div className="nd-card p-4">
            <TrendingUp size={16} style={{ color: 'var(--nd-success)' }} />
            <p className="mt-2 text-[22px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>{money(summary.monthIncome, currency)}</p>
            <p className="text-[11.5px] font-medium uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>In this month</p>
          </div>
          <div className="nd-card p-4">
            <TrendingDown size={16} style={{ color: 'var(--nd-coral-deep)' }} />
            <p className="mt-2 text-[22px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>{money(summary.monthExpense, currency)}</p>
            <p className="text-[11.5px] font-medium uppercase tracking-wide" style={{ color: 'var(--nd-text-3)' }}>Out this month</p>
          </div>
        </div>

        {adding && (
          <div className="mt-4 nd-anim">
            <AddTransaction onDone={() => setAdding(false)} />
          </div>
        )}

        {/* 30-day spend strip — plain CSS so this route never loads recharts */}
        <div className="mt-4 nd-card p-4 nd-anim nd-anim-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="nk-section-title">Last 30 days</p>
            <label className="flex min-h-11 items-center gap-2 text-xs" style={{ color: 'var(--nd-text-2)' }}>
              Monthly budget
              <input
                aria-label="Monthly budget"
                type="number"
                min="0"
                inputMode="decimal"
                className="nd-input !w-32"
                value={budgetDraft}
                placeholder="Set budget"
                onChange={(event) => setBudgetDraft(event.target.value)}
                onBlur={() => setBudget(Math.max(0, Number(budgetDraft) || 0))}
              />
            </label>
            {budgetLeft !== null && (
              <p className="nk-habit-meta">
                Budget {money(budget, currency)} ·{' '}
                <span style={{ color: budgetLeft < 0 ? 'var(--nd-coral-deep)' : 'var(--nd-success)' }}>
                  {budgetLeft < 0 ? 'over by ' : 'left '}
                  {money(Math.abs(budgetLeft), currency)}
                </span>
              </p>
            )}
          </div>
          <div className="nk-spark" role="img" aria-label="Daily spending over the last 30 days">
            {spark.map((s) => (
              <span
                key={s.day}
                className={cn('nk-spark-bar', s.total > 0 && 'is-filled')}
                style={{ height: `${Math.max(3, (s.total / peak) * 100)}%` }}
                title={`${s.day}: ${money(s.total, currency)}`}
              />
            ))}
          </div>
          {txs.length === 0 && <p className="mt-2 text-[13px]" style={{ color: 'var(--nd-text-2)' }}>Bars appear here once you add an expense.</p>}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 nd-anim nd-anim-3 md:grid-cols-2">
          <div className="nd-card p-4">
            <p className="nk-section-title">Top categories this month</p>
            {byCategory.length === 0 ? (
              <p className="mt-1 text-[13px]" style={{ color: 'var(--nd-text-2)' }}>Nothing spent yet.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {byCategory.map(([name, total]) => (
                  <li key={name} className="flex items-center gap-2">
                    <span className="nk-cat-dot" style={{ background: catColor(name) }} aria-hidden />
                    <span className="flex-1 truncate text-[13px]">{name}</span>
                    <span className="text-[13px] font-semibold">{money(total, currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="nd-card p-4">
            <p className="nk-section-title">Goals</p>
            {goals.length === 0 ? <p className="mt-1 text-[13px]" style={{ color: 'var(--nd-text-2)' }}>No goals yet.</p> : null}
            <ul className="mt-2 flex flex-col gap-3">
              {goals.map((g) => {
                const pct = Math.min(100, Math.round((g.saved / Math.max(1, g.target)) * 100));
                return (
                  <li key={g.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">{g.name}</span>
                      <span className="nk-habit-meta">{pct}%</span>
                    </div>
                    <div className="nk-goal-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.name} progress`}>
                      <span style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="nk-habit-meta">
                        {money(g.saved, currency)} of {money(g.target, currency)}
                      </span>
                      <button type="button" className="nk-link" onClick={() => addToGoal(g.id, Math.round(g.target / 10) || 100)}>
                        Add 10% <ArrowRight size={11} className="inline" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                className="nd-input !w-28"
                placeholder="Goal"
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                aria-label="Goal name"
              />
              <input
                className="nd-input !w-24"
                inputMode="decimal"
                placeholder="Target"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                aria-label="Goal target"
              />
              <button type="button" className="nd-btn-ghost" onClick={addGoalNow}>
                <Target size={14} /> Add
              </button>
            </div>
          </div>
        </div>

        <section className="mt-4 nd-card p-4" aria-labelledby="money-bills-heading">
          <div className="flex items-center gap-2">
            <CalendarClock size={16} style={{ color: 'var(--nd-text-3)' }} />
            <h2 id="money-bills-heading" className="nk-section-title !m-0">Recurring bills & reminders</h2>
          </div>
          <form className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_7rem_auto]" onSubmit={(event) => { event.preventDefault(); addBillNow(); }}>
            <input className="nd-input min-h-11 min-w-0" aria-label="Recurring bill name" placeholder="Bill name" value={billName} onChange={(event) => setBillName(event.target.value)} />
            <input className="nd-input min-h-11" aria-label="Recurring bill amount" type="number" min="0" inputMode="decimal" placeholder="Amount" value={billAmount} onChange={(event) => setBillAmount(event.target.value)} />
            <input className="nd-input min-h-11" aria-label="Recurring bill due day" type="number" min="1" max="31" inputMode="numeric" value={billDueDay} onChange={(event) => setBillDueDay(event.target.value)} />
            <button type="submit" className="nd-btn-cta min-h-11 justify-center" disabled={!billName.trim()}><Plus size={14} /> Add bill</button>
          </form>
          {bills.length === 0 ? (
            <p className="mt-3 text-sm" style={{ color: 'var(--nd-text-2)' }}>Add monthly bills to see upcoming, due-soon, overdue, and paid status here.</p>
          ) : (
            <ul className="mt-3 divide-y" aria-label="Recurring bills">
              {bills.map((bill) => {
                const status = billStatus(bill);
                const statusLabel = status === 'paid' ? 'Paid this month' : status === 'overdue' ? 'Overdue' : status === 'soon' ? `Due soon · day ${bill.due_day}` : `Due day ${bill.due_day}`;
                return (
                  <li key={bill.id} className="flex flex-wrap items-center gap-2 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{bill.name}{bill.amount > 0 ? ` · ${money(bill.amount, currency)}` : ''}</p>
                      <p className="text-xs" style={{ color: status === 'overdue' ? 'var(--nd-coral-deep)' : status === 'paid' ? 'var(--nd-success)' : 'var(--nd-text-3)' }}>{statusLabel}</p>
                    </div>
                    {status !== 'paid' && <button type="button" className="nd-btn-ghost min-h-11" onClick={() => markBillPaid(bill)}><Check size={14} /> Mark paid</button>}
                    <button type="button" className="nd-icon-btn min-h-11 min-w-11 !text-[#DC2626]" aria-label={`Delete ${bill.name} bill reminder`} onClick={() => removeBill(bill.id)}><Trash2 size={14} /></button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs" style={{ color: 'var(--nd-text-3)' }}>Reminders are shown in NikNote when you open the tracker; browser notifications depend on permission and device support.</p>
        </section>

        <div className="mt-4 nd-card overflow-hidden nd-anim nd-anim-4">
          <div className="px-4 pt-4 pb-2 flex items-baseline justify-between">
            <p className="nk-section-title !m-0">Transactions</p>
            <p className="nk-habit-meta">{monthLabel}</p>
          </div>
          <div className="flex flex-col gap-2 px-4 pb-3 sm:flex-row sm:flex-wrap">
            <input
              className="nd-input min-h-11 min-w-0 flex-1"
              aria-label="Search transactions"
              placeholder="Search category, note, account"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <select className="nd-select min-h-11" aria-label="Filter transaction type" value={kindFilter} onChange={(event) => setKindFilter(event.target.value as typeof kindFilter)}>
              <option value="all">All types</option><option value="expense">Expenses</option><option value="income">Income</option>
            </select>
            <select className="nd-select min-h-11" aria-label="Filter transaction category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="all">All categories</option>
              {transactionCategories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
            <button type="button" className="nd-btn-ghost min-h-11 justify-center" onClick={exportCsv} disabled={matchingTransactions.length === 0}>
              <Download size={15} /> Export CSV
            </button>
          </div>
          {matchingTransactions.length > 50 && <p className="px-4 pb-2 text-xs" style={{ color: 'var(--nd-text-3)' }}>Showing the 50 most recent matches; CSV export includes all {matchingTransactions.length}.</p>}
          {filteredRecent.length === 0 ? (
            <p className="px-4 pb-4 pt-1 text-[13px]" style={{ color: 'var(--nd-text-2)' }}>{txs.length === 0 ? 'Nothing recorded yet.' : 'No transactions match these filters.'}</p>
          ) : (
            <>
              <ul className="divide-y sm:hidden" aria-label="Recent transactions">
                {filteredRecent.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="nk-cat-dot" style={{ background: catColor(t.category) }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold">{t.category}</span>
                        <span className="shrink-0 text-[13px] font-semibold" style={{ color: t.kind === 'income' ? 'var(--nd-success)' : 'var(--nd-text)' }}>
                          {t.kind === 'income' ? '+' : '−'}{money(Number(t.amount || 0), currency)}
                        </span>
                      </div>
                      <p className="truncate text-[11px]" style={{ color: 'var(--nd-text-3)' }}>{t.note || t.account || 'No note'}</p>
                      <p className="mt-0.5 text-[10px]" style={{ color: 'var(--nd-text-3)' }}>{t.occurred_on} · {t.account}</p>
                    </div>
                    <button
                      type="button"
                      className="nd-icon-btn !min-h-11 !min-w-11 !text-[#DC2626]"
                      aria-label={`Delete ${t.category} transaction`}
                      title={`Delete ${t.category} transaction`}
                      onClick={() => removeTx(t.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="nd-table">
                  <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Note</th>
                  <th>Account</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {filteredRecent.map((t) => (
                  <tr key={t.id}>
                    <td className="whitespace-nowrap" style={{ color: 'var(--nd-text-3)' }}>{t.occurred_on}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        <span className="nk-cat-dot" style={{ background: catColor(t.category) }} aria-hidden />
                        {t.category}
                      </span>
                    </td>
                    <td className="truncate" style={{ maxWidth: 220 }}>{t.note || '—'}</td>
                    <td style={{ color: 'var(--nd-text-3)' }}>{t.account}</td>
                    <td
                      className="whitespace-nowrap font-semibold"
                      style={{ textAlign: 'right', color: t.kind === 'income' ? 'var(--nd-success)' : 'var(--nd-text)' }}
                    >
                      {t.kind === 'income' ? '+' : '−'}{money(Number(t.amount || 0), currency)}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="nd-icon-btn !text-[#DC2626]"
                        title={`Delete ${t.category} transaction`}
                        onClick={() => removeTx(t.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </DesktopShell>
  );
};

export default DesktopMoney;
