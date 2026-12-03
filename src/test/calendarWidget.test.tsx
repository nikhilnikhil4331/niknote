import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CalendarWidget } from '@/components/desktop/CalendarWidget';
import type { NikTask } from '@/components/desktop/store';

const task = (over: Partial<NikTask>): NikTask => ({
  id: Math.random().toString(36).slice(2),
  title: 't',
  status: 'todo',
  createdAt: '2026-01-01',
  ...over,
});

const TODAY = new Date();
const THIS_MONTH = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, '0')}`;

describe('CalendarWidget', () => {
  it('shows the month and a full week grid', () => {
    render(
      <CalendarWidget tasks={[]} selectedDate={`${THIS_MONTH}-15`} onSelectDate={() => {}} />,
    );
    // seven weekday headers, Monday first
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
      expect(screen.getByLabelText(d)).toBeInTheDocument();
    }
    // every real day of the month is a button
    const days = screen.getAllByRole('button').filter((b) => /^\d+/.test(b.getAttribute('aria-label') ?? ''));
    expect(days.length).toBeGreaterThanOrEqual(28);
    expect(days.length).toBeLessThanOrEqual(31);
  });

  it('marks today and the selected day, and reports both in the label', () => {
    const selected = `${THIS_MONTH}-15`;
    const { container } = render(
      <CalendarWidget tasks={[]} selectedDate={selected} onSelectDate={() => {}} />,
    );
    expect(container.querySelectorAll('.nn-cal-day.is-today').length).toBe(1);
    expect(container.querySelectorAll('.nn-cal-day.is-selected').length).toBe(1);
    // the selected button is announced as pressed
    const pressed = screen.getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(pressed.length).toBe(1);
  });

  it('tells a screen reader how much work sits on a day', () => {
    const due = `${THIS_MONTH}-12`;
    render(
      <CalendarWidget
        tasks={[task({ due }), task({ due, status: 'done' }), task({ due })]}
        selectedDate={due}
        onSelectDate={() => {}}
      />,
    );
    // 3 tasks: two open, one done — the count is in the accessible name
    expect(screen.getByRole('button', { name: /12 .*, 3 tasks/ })).toBeInTheDocument();
  });

  it('calls back with the clicked day', () => {
    const onSelect = vi.fn();
    render(
      <CalendarWidget tasks={[]} selectedDate={`${THIS_MONTH}-01`} onSelectDate={onSelect} />,
    );
    const day = screen.getAllByRole('button').find((b) => /^15 /.test(b.getAttribute('aria-label') ?? ''));
    expect(day).toBeTruthy();
    fireEvent.click(day!);
    expect(onSelect).toHaveBeenCalledWith(`${THIS_MONTH}-15`);
  });

  it('moves by day and by month from the keyboard', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <CalendarWidget tasks={[]} selectedDate={`${THIS_MONTH}-10`} onSelectDate={onSelect} />,
    );
    const grid = container.querySelector('.nn-cal-grid') as HTMLElement;
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenLastCalledWith(`${THIS_MONTH}-11`);
    // Each key press is computed from the `selectedDate` PROP, not from the
    // previous key press — the component is controlled, so a caller that does
    // not re-render keeps the old anchor. Pinning the actual behaviour here so
    // the contract is explicit rather than accidental.
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(onSelect).toHaveBeenLastCalledWith(`${THIS_MONTH}-17`);
    // month paging does not silently change the selected date
    const before = onSelect.mock.calls.length;
    fireEvent.keyDown(grid, { key: 'PageDown' });
    expect(onSelect.mock.calls.length).toBe(before);
  });

  it('never renders a day outside the selected month', () => {
    const { container } = render(
      <CalendarWidget tasks={[]} selectedDate={`${THIS_MONTH}-01`} onSelectDate={() => {}} />,
    );
    // padding cells are not buttons, so no phantom dates are clickable
    const buttons = container.querySelectorAll('.nn-cal-day');
    const labels = Array.from(buttons).map((b) => b.getAttribute('aria-label') ?? '');
    // Labels read "15 December", so the month is checked by name; the count of
    // real day buttons must equal the length of the month exactly.
    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' });
    expect(labels.every((l) => l.includes(monthName))).toBe(true);
    const daysInMonth = new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 0).getDate();
    expect(labels.length).toBe(daysInMonth);
  });
});
