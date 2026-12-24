export interface MoneyExportRow {
  occurred_on: string;
  kind: string;
  amount: number | string;
  category: string;
  note?: string | null;
  account?: string | null;
}

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  // Prevent spreadsheet formula injection for user-controlled labels and notes.
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function moneyTransactionsToCsv(rows: readonly MoneyExportRow[]): string {
  const lines = [
    ['Date', 'Type', 'Amount', 'Category', 'Note', 'Account'].map(csvCell).join(','),
    ...rows.map((row) => [
      row.occurred_on,
      row.kind,
      Number(row.amount) || 0,
      row.category,
      row.note,
      row.account,
    ].map(csvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}
