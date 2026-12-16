import { describe, expect, it } from 'vitest';
import { buildHabitReminderSchedule } from '@/lib/habitReminderSchedule';

const dayKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

describe('habit reminder scheduling', () => {
  it('uses the selected schedule, local time, and stable IDs while ignoring invalid/duplicate times', () => {
    const monday = new Date(2026, 0, 5, 7, 0, 0);
    const reminders = buildHabitReminderSchedule([{
      id: 'read', name: 'Read', days: [monday.getDay()], target: 1,
      reminderOn: true, reminders: ['08:15', '08:15', '25:00', '10:90'],
    }], {}, 'owner-a', monday, 3);

    expect(reminders).toHaveLength(1);
    expect(reminders[0].at.getFullYear()).toBe(2026);
    expect(reminders[0].at.getMonth()).toBe(0);
    expect(reminders[0].at.getDate()).toBe(5);
    expect(reminders[0].at.getHours()).toBe(8);
    expect(reminders[0].at.getMinutes()).toBe(15);
    expect(reminders[0].id).toBe(buildHabitReminderSchedule([{
      id: 'read', name: 'Read', days: [monday.getDay()], target: 1,
      reminderOn: true, reminders: ['08:15'],
    }], {}, 'owner-a', monday, 3)[0].id);
  });

  it('skips archived, disabled, unscheduled, already-completed, and past reminders', () => {
    const start = new Date(2026, 0, 5, 9, 0, 0);
    const habits = [
      { id: 'done', name: 'Done', days: [start.getDay()], target: 1, reminderOn: true, reminders: ['10:00'] },
      { id: 'rest', name: 'Rest', days: [(start.getDay() + 1) % 7], target: 1, reminderOn: true, reminders: ['10:00'] },
      { id: 'off', name: 'Off', days: [start.getDay()], target: 1, reminderOn: false, reminders: ['10:00'] },
      { id: 'old', name: 'Old', days: [start.getDay()], target: 1, reminderOn: true, reminders: ['08:00'] },
      { id: 'archived', name: 'Archived', days: [start.getDay()], target: 1, archived: true, reminderOn: true, reminders: ['10:00'] },
    ];
    const entries = { [`done|${dayKey(start)}`]: { v: 1 } };
    const reminders = buildHabitReminderSchedule(habits, entries, 'owner-a', start, 1);
    expect(reminders.map((item) => item.habitId)).toEqual([]);
  });
});
