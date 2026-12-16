import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { moneyStore, routineStore } = vi.hoisted(() => ({
  moneyStore: {
    txs: [{
      id: 'tx-1', kind: 'expense', amount: 240, category: 'Food', note: 'Lunch',
      occurred_on: '2026-11-28', account: 'UPI', to_account: null,
    }],
    goals: [], bills: [{ id: 'bill-1', name: 'Internet', amount: 800, due_day: 31, last_paid_month: null }], currency: 'INR', budget: 5000, today: '2026-11-28',
    summary: { balance: -240, monthIncome: 0, monthExpense: 240 },
    removeTx: vi.fn(), addTx: vi.fn(), addGoal: vi.fn(), addToGoal: vi.fn(), setBudget: vi.fn(),
    addBill: vi.fn(), updateBill: vi.fn(), removeBill: vi.fn(),
  },
  routineStore: {
    activeHabits: [],
    state: { entries: {} },
    toggleHabitDone: vi.fn(), deleteHabit: vi.fn(), updateHabit: vi.fn(), addHabit: vi.fn(),
  },
}));

vi.mock('@/components/desktop/DesktopShell', () => ({
  DesktopShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/components/desktop/useMoneyStore', () => ({ useMoneyStore: () => moneyStore }));
vi.mock('@/components/habits/RoutineProvider', () => ({
  RoutineProvider: ({ children }: { children: React.ReactNode }) => children,
  useRoutine: () => routineStore,
}));

import DesktopMoney from '@/pages/DesktopMoney';
import DesktopHabit from '@/pages/DesktopHabit';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('mobile tracker surfaces', () => {
  it('shows recent money transactions as touch-friendly phone rows', () => {
    render(<DesktopMoney />);

    const phoneList = screen.getByRole('list', { name: 'Recent transactions' });
    expect(phoneList).toBeInTheDocument();
    expect(phoneList).toHaveTextContent('Food');
    expect(phoneList).toHaveTextContent('Lunch');
    expect(phoneList).toHaveTextContent('₹240');
    expect(within(phoneList).getByRole('button', { name: 'Delete Food transaction' })).toBeInTheDocument();
    expect(phoneList.className).toContain('sm:hidden');

    const main = phoneList.closest('.mx-auto');
    expect(main?.className).toContain('px-4');
    expect(main?.className).toContain('sm:px-6');
  });

  it('exposes budget controls, filters, CSV export, and recurring bill payment actions', () => {
    render(<DesktopMoney />);

    expect(screen.getByRole('spinbutton', { name: 'Monthly budget' })).toHaveValue(5000);
    const typeFilter = screen.getByRole('combobox', { name: 'Filter transaction type' });
    fireEvent.change(typeFilter, { target: { value: 'income' } });
    expect(screen.getByText('No transactions match these filters.')).toBeInTheDocument();
    fireEvent.change(typeFilter, { target: { value: 'all' } });

    fireEvent.change(screen.getByRole('textbox', { name: 'Search transactions' }), { target: { value: 'Lunch' } });
    expect(screen.getByRole('list', { name: 'Recent transactions' })).toHaveTextContent('Lunch');
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled();

    expect(screen.getByRole('heading', { name: 'Recurring bills & reminders' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark paid' }));
    expect(moneyStore.updateBill).toHaveBeenCalledWith('bill-1', { last_paid_month: '2026-11' });
    expect(moneyStore.addTx).toHaveBeenCalledWith(expect.objectContaining({ kind: 'expense', category: 'Bills', note: 'Internet', occurred_on: '2026-11-28' }));
  });

  it('offers the desktop transaction table at wider breakpoints without removing it', () => {
    const { container } = render(<DesktopMoney />);
    const table = container.querySelector('.nd-table');
    expect(table).toBeInTheDocument();
    expect(table?.parentElement?.className).toContain('sm:block');
  });

  it('keeps habit creation and summary controls in a single-column phone layout', () => {
    const { container } = render(<DesktopHabit />);
    const main = container.querySelector('.mx-auto');
    expect(main?.className).toContain('px-4');
    expect(screen.getByRole('button', { name: /new habit/i })).toBeInTheDocument();

    const add = screen.getByRole('button', { name: /new habit/i });
    expect(add.className).toContain('w-full');
    expect(add.className).toContain('sm:w-auto');
  });
});

describe('tracker navigation on phones', () => {
  it('mounts the shared mobile dock on money and habit routes', async () => {
    const { readFileSync } = await import('node:fs');
    const app = readFileSync('src/App.tsx', 'utf8');
    const routes = /const DOCK_ROUTES = \[([^\]]+)\]/.exec(app)?.[1] ?? '';
    expect(routes).toContain('"/money"');
    expect(routes).toContain('"/habit"');
  });

  it('uses browser history for tracker back, with home as the cold-open fallback', async () => {
    const { readFileSync } = await import('node:fs');
    const shell = readFileSync('src/components/trackers/TrackerShell.tsx', 'utf8');
    expect(shell).toContain('if (canGoBack()) navigate(-1)');
    expect(shell).toContain("else navigate('/home')");
    expect(shell).toContain('aria-label="Go back"');
  });
});
