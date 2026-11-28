// One wording rule for every desktop date.
//
// Before dates.ts, the same note could read "28 Nov 2026", "Today" and
// "3h ago" depending on which component rendered it. These tests pin the
// rule so a refactor cannot quietly reintroduce a third phrasing.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayKey, dayLabel, fullDate, monthLabel, relativeStamp } from '@/components/desktop/dates';

/** ISO timestamp `daysAgo` days and `hoursAgo` hours in the past. */
const at = (daysAgo: number, hoursAgo = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setMinutes(d.getMinutes() - hoursAgo * 60);
  return d.toISOString();
};

describe('desktop date wording', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // A fixed Wednesday so weekday output is deterministic.
    vi.setSystemTime(new Date(2026, 10, 25, 15, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('writes sub-minute timestamps as "Just now"', () => {
    expect(relativeStamp(new Date().toISOString())).toBe('Just now');
  });

  it('writes minutes and hours relatively within today', () => {
    expect(relativeStamp(at(0, 0.5))).toBe('30m ago');
    expect(relativeStamp(at(0, 3))).toBe('3h ago');
  });

  it('writes yesterday and this week by name', () => {
    expect(relativeStamp(at(1, 2))).toBe('Yesterday');
    expect(relativeStamp(at(2))).toBe('Monday');
  });

  it('falls back to a date once the week is over, with the year only when it differs', () => {
    expect(relativeStamp(at(10))).toBe('15 Nov');
    expect(relativeStamp('2025-03-04T10:00:00')).toBe('4 Mar 2025');
  });

  it('never returns an empty string for bad input — the UI shows an em dash', () => {
    expect(relativeStamp(null)).toBe('—');
    expect(relativeStamp('not-a-date')).toBe('—');
    expect(fullDate(undefined)).toBe('—');
  });

  it('keeps fullDate always-year-bearing for metadata rows', () => {
    expect(fullDate(at(2))).toBe('23 Nov 2026');
  });

  it('labels day headings with Today / Yesterday / weekday', () => {
    expect(dayLabel('2026-11-25')).toBe('Today');
    expect(dayLabel('2026-11-24')).toBe('Yesterday');
    expect(dayLabel('2026-11-22')).toBe('Sunday');
    expect(dayLabel('2026-10-01')).toBe('1 Oct');
  });

  it('formats month headings and derives stable day keys', () => {
    expect(monthLabel(new Date(2026, 10, 25))).toBe('November 2026');
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(dayKey('2026-11-25T09:30:00')).toBe('2026-11-25');
  });
});
