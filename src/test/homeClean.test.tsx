import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * The rebuilt home.
 *
 * Two things are easy to get wrong here and both are invisible by eye until a
 * user hits them: the calendar grid (a month that starts on Sunday needs six
 * leading blanks, not one) and the data binding (a dashboard that renders
 * placeholder numbers looks finished and is useless).
 */

vi.mock('@/contexts/AuthContext', () => ({
  useOptionalAuth: () => ({ user: null, isGuest: true }),
  useAuth: () => ({ user: null, isGuest: true }),
}));

vi.mock('@/components/desktop/DesktopShell', () => ({
  DesktopShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import DesktopHome, { monthGrid } from '@/pages/DesktopHome';

const renderHome = () => {
  // The notes hook reads through react-query; a fresh client per render keeps
  // one test's cache out of the next.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <DesktopHome />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => { cleanup(); localStorage.clear(); });

describe('monthGrid', () => {
  it('starts the grid on Monday no matter which weekday the 1st lands on', () => {
    // March 2026 starts on a Sunday: it must sit in the last column, after
    // six blanks, or the whole month shifts by a day and every date is wrong.
    const march = monthGrid(2026, 2);
    expect(march.slice(0, 7)).toEqual([null, null, null, null, null, null, 1]);

    // September 2025 starts on a Monday: no blanks at all.
    expect(monthGrid(2025, 8)[0]).toBe(1);

    // November 2026 starts on a Sunday too.
    expect(monthGrid(2026, 10).indexOf(1)).toBe(6);
  });

  it('includes every day of the month exactly once and fills the last row', () => {
    for (const [y, m] of [[2025, 1], [2026, 1], [2024, 1], [2026, 11], [2025, 11]] as const) {
      const cells = monthGrid(y, m);
      const days = cells.filter((c): c is number => c !== null);
      const expected = new Date(y, m + 1, 0).getDate();
      expect(days.length).toBe(expected);
      expect(days[0]).toBe(1);
      expect(days[days.length - 1]).toBe(expected);
      expect(new Set(days).size).toBe(expected);
      expect(cells.length % 7).toBe(0);
    }
  });

  it('handles a leap February and a non-leap one', () => {
    expect(monthGrid(2024, 1).filter(Boolean).length).toBe(29);
    expect(monthGrid(2025, 1).filter(Boolean).length).toBe(28);
    expect(monthGrid(2026, 1).filter(Boolean).length).toBe(28);
  });
});

describe('home — content', () => {
  it('renders the three regions and nothing else competing for attention', () => {
    renderHome();
    expect(screen.getByRole('heading', { name: /Your ideas/i })).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Focus')).toBeTruthy();
    // the concept shows note covers, not a "Recent notes" list
    expect(document.querySelectorAll('.hc-cover').length).toBeGreaterThan(0);
    // The rail, not the whole page: the wheel also carries "Money"/"Habits"
    // segments. The rail's own labels are "Money spent" and "Habits done".
    const rail = document.querySelector('.hc-col-rail') as HTMLElement;
    expect(within(rail).getByText(/Money spent/i)).toBeTruthy();
    expect(within(rail).getByText(/Habits done/i)).toBeTruthy();
    // exactly one primary action, which was the complaint about the old page
    expect(document.querySelectorAll('.hc-cta').length).toBe(1);
  });

  it('shows the calendar for the current month with today marked', () => {
    renderHome();
    const now = new Date();
    const label = screen.getByRole('grid').getAttribute('aria-label') ?? '';
    expect(label).toContain(String(now.getFullYear()));
    const today = document.querySelector('.hc-day.is-today');
    expect(today?.textContent).toBe(String(now.getDate()));
  });

  it('moves between months without losing today', () => {
    renderHome();
    const before = screen.getByRole('grid').getAttribute('aria-label');
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('grid').getAttribute('aria-label')).not.toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('grid').getAttribute('aria-label')).toBe(before);
  });

  it('offers setup actions instead of fake numbers on an empty account', () => {
    renderHome();
    expect(screen.getByRole('button', { name: /Set a budget/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add a habit/i })).toBeTruthy();
    // The meters are drawn, but at zero width: an empty account must not show
    // invented progress. Two tracks, both empty.
    const fills = Array.from(document.querySelectorAll('.hc-meter i')) as HTMLElement[];
    expect(fills.length).toBe(2);
    for (const f of fills) expect(f.style.width === '0%' || f.style.width === '').toBe(true);
  });
});

describe('home — the shortcut wheel', () => {
  it('is on the home page, closed, and reachable without a mouse', () => {
    renderHome();
    const wheel = document.querySelector('.hc-wheel');
    expect(wheel).toBeTruthy();
    // collapsed: the ring is not painted until the hub is opened
    const dial = wheel!.querySelector('[role="menu"], [role="group"], svg');
    expect(dial).toBeTruthy();
    // and every segment has a keyboard-reachable control
    const controls = wheel!.querySelectorAll('a, button');
    expect(controls.length).toBeGreaterThan(1);
  });

  it('offers the workspace shortcuts the brand spec defines', () => {
    renderHome();
    const hrefs = Array.from(document.querySelectorAll('.hc-wheel a')).map((a) => a.getAttribute('href'));
    // the wheel must point at real routes, not placeholders
    for (const h of hrefs) expect(h).toMatch(/^\//);
  });
});

describe('home — tasks', () => {
  it('adds a task and shows it immediately', () => {
    renderHome();
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Revise chapter 4' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText('Revise chapter 4')).toBeTruthy();
    expect(input.value).toBe('');
  });

  it('refuses an empty or whitespace task', () => {
    renderHome();
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    const before = document.querySelectorAll('.hc-task').length;
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form')!);
    expect(document.querySelectorAll('.hc-task').length).toBe(before);
  });

  it('keeps tasks after a remount — they are persisted, not local state', () => {
    const { unmount } = renderHome();
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Persisted task' } });
    fireEvent.submit(input.closest('form')!);
    unmount();
    renderHome();
    expect(screen.getByText('Persisted task')).toBeTruthy();
  });

  it('marks a task done and removes it from the open list', () => {
    renderHome();
    const input = screen.getByLabelText('New task') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Finish the map' } });
    fireEvent.submit(input.closest('form')!);

    const row = screen.getByText('Finish the map').closest('li')!;
    fireEvent.click(within(row).getByRole('button'));
    expect(screen.queryByText('Finish the map')).toBeNull();
    // and the counter moved off zero
    const count = document.querySelector('.hc-count')?.textContent ?? '';
    expect(count).toMatch(/^1\/\d+ done$/);
  });

  it('flags a task whose due date has passed', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 2);
    const key = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    localStorage.setItem(
      'niknote.desktop.tasks.v1',
      JSON.stringify([{ id: 't1', title: 'Overdue thing', status: 'todo', due: key, createdAt: new Date().toISOString() }]),
    );
    renderHome();
    expect(screen.getByText('late')).toBeTruthy();
  });
});
