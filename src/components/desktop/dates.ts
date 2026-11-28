// ============================================================
// One place for desktop date wording.
//
// Before this, "today" was spelled three ways across the workspace:
// the notes table printed "28 Nov 2026" for a note edited this morning,
// the right rail printed "Today", and the relative helper printed
// "3h ago". Same day, three answers. Everything desktop-facing now
// goes through these helpers, which share one locale and one rule:
//
//   < 1 min   → "Just now"
//   < 1 hour  → "12m ago"
//   earlier today → "4h ago"
//   yesterday → "Yesterday"
//   this week → weekday name ("Tuesday")
//   this year → "12 Nov"
//   older     → "12 Nov 2025"
//
// Locale is locked to en-IN to match the rest of the workspace, so the
// output does not change with the browser's language.
// ============================================================

const LOCALE = 'en-IN';

/** Midnight-anchored day key, e.g. "2026-11-28". */
export function dayKey(d: Date | string): string {
  if (typeof d === 'string') return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Whole-day distance between two keys/timestamps (b − a), DST-safe. */
function daysBetween(a: Date, b: Date): number {
  const startOf = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round((startOf(b) - startOf(a)) / 86_400_000);
}

export function parse(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Timestamp for a list or table cell. Answers "how long ago" first and only
 * falls back to a calendar date when the answer stops being useful.
 */
export function relativeStamp(iso?: string | null): string {
  const d = parse(iso);
  if (!d) return '—';
  const now = new Date();
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000);

  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;

  const delta = daysBetween(d, now);
  if (delta === 0) return `${Math.floor(mins / 60)}h ago`;
  if (delta === 1) return 'Yesterday';
  if (delta > 1 && delta < 7) return d.toLocaleDateString(LOCALE, { weekday: 'long' });

  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** Calendar date, always with the year — for editors and metadata rows. */
export function fullDate(iso?: string | null): string {
  const d = parse(iso);
  if (!d) return '—';
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "Today" / "Yesterday" / "Tuesday" / "12 Nov" — for day headings. */
export function dayLabel(key?: string | null): string {
  const d = parse(key);
  if (!d) return '—';
  const now = new Date();
  const delta = daysBetween(d, now);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Yesterday';
  if (delta > 1 && delta < 7) return d.toLocaleDateString(LOCALE, { weekday: 'long' });
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

/** "November 2026" — month headings. */
export function monthLabel(d: Date = new Date()): string {
  return d.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
}
