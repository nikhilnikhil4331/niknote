// ============================================================
// DesktopHome — NikNote 2.0 dashboard (guest mode)
//
// These tests assert the *new* contract, including the audit fixes:
//  • one analytics heading (no duplicate "Focus Insights");
//  • complete metric labels (never truncated captions);
//  • compact, actionable empty state instead of a huge blank card;
//  • theme control with light / dark / system;
//  • every quick action wired to a real screen.
// ============================================================

import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// ---- context/hook mocks: keep the test 100% local (guest mode) ----
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'local-guest-test', email: null }, signOut: vi.fn() }),
  useOptionalAuth: () => ({ user: { id: 'local-guest-test', email: null } }),
}));
vi.mock('@/hooks/useAccountName', () => ({
  useAccountName: () => ({ fullName: '' }),
}));
vi.mock('@/hooks/useStreak', () => ({
  useStreak: () => ({ streak: { currentStreak: 0, longestStreak: 0, lastActiveDate: null }, recordActivity: vi.fn() }),
}));
vi.mock('@/contexts/PremiumContext', () => ({
  usePremiumContext: () => ({ isPremium: false }),
}));
vi.mock('@/hooks/useNotebooks', () => ({
  useNotebooks: () => ({
    notebooks: [], loading: false,
    createNotebook: vi.fn(), updateNotebook: vi.fn(), deleteNotebook: vi.fn(), refetch: vi.fn(),
  }),
}));

import DesktopHome from './DesktopHome';

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <DesktopHome />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});
afterEach(cleanup);

describe('DesktopHome — Signature Workspace dashboard (guest)', () => {
  it('opens on the hero, with the brand voice and real numbers', () => {
    renderHome();
    // The hero replaced the time-of-day greeting: the page now says what the
    // product is rather than what hour it is. One h1, in the brand's voice.
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/make room for ideas/i);
    // The lede is the brand line, not marketing gloss.
    expect(screen.getAllByText(/capture thoughts, build better ideas/i).length).toBeGreaterThan(0);
    // Numbers come from the stores. A guest has none, so they read zero
    // rather than being hidden — a dashboard with no numbers is a brochure.
    expect(screen.getAllByText(/^notes$/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/done today/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/day streak/i).length).toBeGreaterThan(0);
  });

  it('exposes every quick action and a working "more" menu', () => {
    renderHome();
    for (const label of ['New note', 'Quick note', 'New task', 'Template', 'Focus']) {
      expect(screen.getAllByTitle(new RegExp(`^${label}`, 'i')).length).toBeGreaterThan(0);
    }
    // PDF / scan / AI live behind the "More" menu — still real targets
    fireEvent.click(screen.getByTitle(/^More/i));
    for (const label of ['Upload PDF', 'Scan notes', 'AI generate']) {
      expect(screen.getAllByRole('button', { name: label }).length).toBeGreaterThan(0);
    }
  });

  it('shows a compact, actionable empty notes state — not a large blank card', () => {
    renderHome();
    expect(screen.getAllByText(/your first page is waiting/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('Biology Class Notes')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /start writing/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /browse templates/i }).length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem('niknote.mobile.notebooks.v1') || '[]')).toHaveLength(0);
  });

  it('renders the focus timer panel with all three modes and presets', () => {
    renderHome();
    expect(screen.getAllByRole('tab', { name: 'Pomodoro' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('tab', { name: 'Timer' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('tab', { name: 'Stopwatch' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('slider', { name: /timer duration/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: '25 min' }).length).toBeGreaterThan(0);
  });

  it('has exactly one analytics heading and speaks honestly about empty data', async () => {
    renderHome();
    // The analytics panel is lazy (recharts is 410 KB), so wait for the chunk.
    expect(await screen.findByRole('heading', { name: /productivity/i })).toBeInTheDocument();
    // one heading for the module — the old duplicate is gone
    expect(screen.getAllByRole('heading', { name: /productivity/i })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: /^focus insights$/i })).not.toBeInTheDocument();
    // empty analytics is an actionable state, not a blank chart
    expect(screen.getAllByText(/your progress starts here/i).length).toBeGreaterThan(0);
    // Focus insights is reachable as a tab inside the same module
    fireEvent.click(screen.getByRole('tab', { name: /focus insights/i }));
    expect(screen.getAllByText(/no focus sessions yet/i).length).toBeGreaterThan(0);
  });

  it('labels every metric completely (no truncated captions)', async () => {
    renderHome();
    // Same lazy boundary: the labels live inside AnalyticsPanel.
    expect(await screen.findByText('Focus time')).toBeInTheDocument();
    for (const label of ['Focus time', 'Tasks done', 'Notes made', 'Habit score']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it('offers a functional theme control with light, dark and system', () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /appearance:/i }));
    expect(screen.getByRole('menuitemradio', { name: /paper studio/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: /midnight studio/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: /system/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitemradio', { name: /midnight studio/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('niknote.workspace.theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: /appearance:/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /paper studio/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('groups navigation and keeps every route reachable', () => {
    renderHome();
    const nav = screen.getByRole("navigation", { name: /^primary$/i });
    for (const group of ['Workspace', 'Plan & Focus', 'Tools', 'Library']) {
      expect(within(nav).getAllByText(group).length).toBeGreaterThan(0);
    }
    for (const item of ['Home', 'My Notes', 'Playground', 'AI Assistant', 'Calendar', 'Tasks', 'Habit Tracker', 'Focus Timer', 'Money Tracker', 'Templates', 'Shared with me', 'Trash']) {
      expect(within(nav).getAllByRole('button', { name: new RegExp(item, 'i') }).length).toBeGreaterThan(0);
    }
  });

  it('new task modal adds a real task — visible in the rail instantly', () => {
    renderHome();
    fireEvent.click(screen.getAllByTitle(/^New task/i)[0]);
    const dialog = screen.getByRole('dialog', { name: /new task/i });
    const input = within(dialog).getByLabelText(/task title/i);
    fireEvent.change(input, { target: { value: 'Revise physics formulas' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /add task/i }));
    expect(screen.getAllByText('Revise physics formulas').length).toBeGreaterThan(0);
    const saved = JSON.parse(localStorage.getItem('niknote.desktop.tasks.v1') || '[]');
    expect(saved.some((t: { title: string }) => t.title === 'Revise physics formulas')).toBe(true);
  });

  it('quick create in the shell opens the same task composer', async () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /^new$/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /new task/i }));
    await act(async () => {});
    expect(screen.getByRole('dialog', { name: /new task/i })).toBeInTheDocument();
  });

  it('pinned notes float to the top and appear in the Pinned tab', async () => {
    localStorage.setItem(
      'niknote.mobile.notebooks.v1',
      JSON.stringify([
        { id: 'n1', title: 'Physics rotation', blocks: [], created_at: '2026-10-28T09:00:00.000Z', updated_at: '2026-10-28T09:00:00.000Z' },
        { id: 'n2', title: 'Exam plan', blocks: [], created_at: '2026-10-27T09:00:00.000Z', updated_at: '2026-10-27T09:00:00.000Z' },
      ]),
    );
    renderHome();
    await act(async () => {});
    expect(screen.getAllByText('Physics rotation').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /options for physics rotation/i }));
    fireEvent.click(screen.getByRole('button', { name: /pin to top/i }));
    const meta = JSON.parse(localStorage.getItem('niknote.desktop.noteMeta.v1') || '{}');
    expect(meta.n1?.pinned).toBe(true);

    fireEvent.click(screen.getAllByRole('tab', { name: 'Pinned' })[0]);
    expect(screen.getAllByText('Physics rotation').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Exam plan').length).toBe(0);
  });

  it('habit week strip writes and clears a real day entry', async () => {
    localStorage.setItem(
      'niknote.desktop.habits.v1',
      JSON.stringify([{ id: 'h1', name: 'Read 20 pages', emoji: '📚', color: '#3f7f52', target: 7, unit: 'days', days: {} }]),
    );
    renderHome();
    await act(async () => {});
    const dot = screen.getAllByRole('button', { name: /read 20 pages on/i })[0];
    fireEvent.click(dot);
    const saved = JSON.parse(localStorage.getItem('niknote.desktop.habits.v1') || '[]');
    expect(Object.keys(saved[0].days).length).toBe(1);
    fireEvent.click(screen.getAllByRole('button', { name: /read 20 pages on/i })[0]);
    const cleared = JSON.parse(localStorage.getItem('niknote.desktop.habits.v1') || '[]');
    expect(Object.keys(cleared[0].days).length).toBe(0);
  });

  it('leads with the newest note, and stops leading when you filter', async () => {
    localStorage.setItem(
      'niknote.mobile.notebooks.v1',
      JSON.stringify([
        { id: 'a', title: 'Newest thinking', blocks: [], created_at: '2026-10-28T09:00:00.000Z', updated_at: '2026-10-28T09:00:00.000Z' },
        { id: 'b', title: 'Older reference', blocks: [], created_at: '2026-10-27T09:00:00.000Z', updated_at: '2026-10-27T09:00:00.000Z' },
        { id: 'c', title: 'Oldest reference', blocks: [], created_at: '2026-10-26T09:00:00.000Z', updated_at: '2026-10-26T09:00:00.000Z' },
      ]),
    );
    const { container } = renderHome();
    await act(async () => {});

    // exactly one lead card, and it is the newest note
    const leads = container.querySelectorAll('.nk-note.is-lead');
    expect(leads).toHaveLength(1);
    expect(leads[0].textContent).toContain('Newest thinking');
    expect(screen.getAllByRole('button', { name: /continue newest thinking/i }).length).toBeGreaterThan(0);

    // a search is a specific question — every card weighs the same again
    fireEvent.change(screen.getByLabelText(/search within notes/i), { target: { value: 'reference' } });
    expect(container.querySelectorAll('.nk-note.is-lead')).toHaveLength(0);
  });
});
