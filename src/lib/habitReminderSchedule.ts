export interface ReminderHabit {
  id: string;
  name: string;
  days: number[];
  target: number;
  archived?: boolean;
  reminderOn: boolean;
  reminders: string[];
}

export interface HabitReminderCandidate {
  id: number;
  title: string;
  body: string;
  at: Date;
  habitId: string;
}

function stableNotificationId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2_000_000_000 + 1;
}

/** Build a bounded rolling schedule; stable IDs make replacing the queue safe. */
export function buildHabitReminderSchedule(
  habits: readonly ReminderHabit[],
  entries: Readonly<Record<string, { v?: number }>>,
  ownerId: string,
  now = new Date(),
  horizonDays = 7,
): HabitReminderCandidate[] {
  const scheduled: HabitReminderCandidate[] = [];
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = Math.max(0, Math.min(14, Math.floor(horizonDays)));

  for (let offset = 0; offset < end; offset += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const dayKey = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
    for (const habit of habits) {
      if (habit.archived || !habit.reminderOn || !habit.reminders.length) continue;
      if (habit.days.length && !habit.days.includes(day.getDay())) continue;
      if ((entries[`${habit.id}|${dayKey}`]?.v ?? 0) >= habit.target) continue;
      for (const time of [...new Set(habit.reminders)]) {
        const match = /^(\d{2}):(\d{2})$/.exec(time);
        if (!match) continue;
        const hour = Number(match[1]);
        const minute = Number(match[2]);
        if (hour > 23 || minute > 59) continue;
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
        if (at <= now) continue;
        scheduled.push({
          id: stableNotificationId(`${ownerId}:${habit.id}:${dayKey}:${time}`),
          title: 'NikNote habit reminder',
          body: `Time for ${habit.name}`,
          at,
          habitId: habit.id,
        });
      }
    }
  }
  return scheduled;
}
