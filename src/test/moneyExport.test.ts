import { describe, expect, it } from 'vitest';
import { moneyTransactionsToCsv } from '@/lib/moneyExport';

describe('money CSV export', () => {
  it('exports quoted transaction fields with a spreadsheet-friendly BOM', () => {
    const csv = moneyTransactionsToCsv([{
      occurred_on: '2026-11-28', kind: 'expense', amount: 120.5,
      category: 'Food, groceries', note: 'Market "A"', account: 'UPI',
    }]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Date","Type","Amount","Category","Note","Account"');
    expect(csv).toContain('"2026-11-28","expense","120.5","Food, groceries","Market ""A""","UPI"');
  });

  it('neutralizes formula-like user values before opening the export in a spreadsheet', () => {
    const csv = moneyTransactionsToCsv([{
      occurred_on: '2026-11-28', kind: 'expense', amount: 5,
      category: '=IMPORTXML(1)', note: '+cmd|bad', account: '@start',
    }]);
    expect(csv).toContain("\"'=IMPORTXML(1)\"");
    expect(csv).toContain("\"'+cmd|bad\"");
    expect(csv).toContain("\"'@start\"");
  });
});
