// The desktop Money page reads the same records as the mobile tracker.
// These tests pin the storage contract: one key, one shape, and no leaks
// between a guest and a signed-in owner.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MONEY_KEY, emptyMoney, moneyId, readMoney, writeMoney } from '@/components/desktop/useMoneyStore';

describe('money store', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('returns an empty ledger rather than throwing on a cold key', () => {
    expect(readMoney(LOCAL_MONEY_KEY)).toEqual(emptyMoney());
  });

  it('survives corrupt JSON instead of taking the page down', () => {
    localStorage.setItem(LOCAL_MONEY_KEY, '{not json');
    expect(readMoney(LOCAL_MONEY_KEY).txs).toEqual([]);
  });

  it('normalises a partial record so the UI never reads undefined', () => {
    localStorage.setItem(LOCAL_MONEY_KEY, JSON.stringify({ txs: [{ id: 'a' }], currency: 'USD' }));
    const state = readMoney(LOCAL_MONEY_KEY);
    expect(state.txs).toHaveLength(1);
    expect(state.goals).toEqual([]);
    expect(state.bills).toEqual([]);
    expect(state.currency).toBe('USD');
    expect(state.budget).toBe(0);
  });

  it('round-trips through the same key the mobile screen uses', () => {
    const state = {
      ...emptyMoney(),
      txs: [
        {
          id: 't1',
          kind: 'expense',
          amount: 250,
          category: 'Food',
          note: 'Chai',
          occurred_on: '2026-11-25',
          account: 'Cash',
          to_account: null,
        },
      ],
      budget: 5000,
    };
    writeMoney(LOCAL_MONEY_KEY, state);
    const back = readMoney(LOCAL_MONEY_KEY);
    expect(back.txs[0].amount).toBe(250);
    expect(back.budget).toBe(5000);
  });

  it('scopes records per owner so two accounts cannot see each other', () => {
    writeMoney('niknote.money.v1.u_alpha', { ...emptyMoney(), budget: 111 });
    writeMoney('niknote.money.v1.u_beta', { ...emptyMoney(), budget: 222 });
    expect(readMoney('niknote.money.v1.u_alpha').budget).toBe(111);
    expect(readMoney('niknote.money.v1.u_beta').budget).toBe(222);
  });

  it('generates unique ids', () => {
    const ids = new Set(Array.from({ length: 50 }, moneyId));
    expect(ids.size).toBe(50);
  });
});
