// ============================================================
// NikNote — the Wheel System catalogue.
//
// Ten wheels, all derived from the compass star. The Brand Bible is explicit
// that a wheel is an interaction system, not decoration, and that forcing a
// wheel onto a list or a form makes the product worse. So this file is a
// catalogue, not a mandate: each wheel is mounted only where a radial control
// genuinely beats a list, and every wheel renders an accessible linear
// alternative for keyboard and small screens.
//
// Routes are real product routes so a wheel can never advertise a destination
// that does not exist.
// ============================================================

import type { WheelSegment } from '@/lib/wheelGeometry';

export interface WheelDefinition {
  id: string;
  /** Human name, shown as the accessible name of the wheel. */
  name: string;
  /** What the wheel is for, in the product's own voice. */
  purpose: string;
  /** Where it is mounted. Empty for wheels that are catalogued but not yet placed. */
  placement: string;
  segments: WheelSegment[];
}

/** The signature wheel: eight workspace actions around the brand symbol. */
export const workspaceWheel: WheelDefinition = {
  id: 'workspace',
  name: 'Workspace wheel',
  purpose: 'Main quick actions',
  placement: 'global (command surface)',
  segments: [
    // Routes must exist in src/lib/seoConfig.ts; a test enforces that.
    // WHERE EACH SEGMENT GOES.
    //
    // These used to point straight into the workspace (/notes, /tasks,
    // /calendar, /focus), which is wrong twice over: those routes are
    // `noindex`, so a wheel rendered into the home page's crawlable HTML was
    // linking a public page at private ones, and a signed-out visitor who
    // clicked was bounced to a login wall instead of being shown what the tool
    // does. The public pages in each case describe the same feature with a
    // clear way in, which is better for the reader and correct for the crawler.
    { id: 'write', label: 'Write note', tone: 'blue', href: '/features#notes-editor' },
    { id: 'ai', label: 'AI assistant', tone: 'yellow', href: '/ai' },
    { id: 'tasks', label: 'Tasks', tone: 'coral', href: '/features#tasks' },
    { id: 'calendar', label: 'Calendar', tone: 'blueSoft', href: '/features#calendar' },
    { id: 'focus', label: 'Focus timer', tone: 'yellow', href: '/features#focus' },
    { id: 'habits', label: 'Habits', tone: 'leaf', href: '/habit' },
    // /templates is the signed-in template picker, so it is noindex. The wheel
    // is on the public homepage; it sends people to the public description.
    { id: 'templates', label: 'Templates', tone: 'ivory', href: '/features#templates' },
    { id: 'upload', label: 'Upload', tone: 'coral', href: '/pdf-tools' },
  ],
};

export const focusWheel: WheelDefinition = {
  id: 'focus',
  name: 'Focus wheel',
  purpose: 'Session length for the focus timer',
  placement: 'routine',
  segments: [
    { id: 'p25', label: '25 minutes', tone: 'yellow' },
    { id: 'p45', label: '45 minutes', tone: 'blue' },
    { id: 'p60', label: '60 minutes', tone: 'coral' },
    { id: 'p90', label: '90 minutes', tone: 'leaf' },
  ],
};

export const calendarWheel: WheelDefinition = {
  id: 'calendar',
  name: 'Calendar wheel',
  purpose: 'Move between days and weeks',
  placement: 'routine',
  segments: [
    { id: 'today', label: 'Today', tone: 'blue' },
    { id: 'tomorrow', label: 'Tomorrow', tone: 'blueSoft' },
    { id: 'week', label: 'This week', tone: 'ivory' },
    { id: 'month', label: 'This month', tone: 'coral' },
  ],
};

export const habitWheel: WheelDefinition = {
  id: 'habit',
  name: 'Habit wheel',
  purpose: 'Weekly habit completion at a glance',
  placement: 'habit',
  segments: [
    { id: 'mon', label: 'Monday', tone: 'blue' },
    { id: 'tue', label: 'Tuesday', tone: 'blueSoft' },
    { id: 'wed', label: 'Wednesday', tone: 'leaf' },
    { id: 'thu', label: 'Thursday', tone: 'yellow' },
    { id: 'fri', label: 'Friday', tone: 'coral' },
    { id: 'sat', label: 'Saturday', tone: 'blueSoft' },
    { id: 'sun', label: 'Sunday', tone: 'ivory' },
  ],
};

export const colourWheel: WheelDefinition = {
  id: 'colour',
  name: 'Colour wheel',
  purpose: 'Pick an ink for the editor',
  placement: 'editor',
  segments: [
    { id: 'ink', label: 'Black ink', tone: 'ivory' },
    { id: 'blue', label: 'Blue ink', tone: 'blue' },
    { id: 'coral', label: 'Coral ink', tone: 'coral' },
    { id: 'yellow', label: 'Yellow ink', tone: 'yellow' },
    { id: 'leaf', label: 'Green ink', tone: 'leaf' },
  ],
};

export const arenaWheel: WheelDefinition = {
  id: 'arena',
  name: 'Arena wheel',
  purpose: 'Choose how the assistant works',
  placement: 'ai',
  segments: [
    { id: 'explain', label: 'Explain', tone: 'blue' },
    { id: 'write', label: 'Write', tone: 'coral' },
    { id: 'quiz', label: 'Quiz me', tone: 'yellow' },
    { id: 'code', label: 'Code', tone: 'blueSoft' },
    { id: 'plan', label: 'Plan', tone: 'leaf' },
  ],
};

export const productivityWheel: WheelDefinition = {
  id: 'productivity',
  name: 'Productivity wheel',
  purpose: "Today's progress across the workspace",
  placement: 'home',
  segments: [
    { id: 'notes', label: 'Notes written', tone: 'blue' },
    { id: 'tasks', label: 'Tasks done', tone: 'coral' },
    { id: 'focus', label: 'Focus time', tone: 'yellow' },
    { id: 'habits', label: 'Habits kept', tone: 'leaf' },
  ],
};

export const commandWheel: WheelDefinition = {
  id: 'command',
  name: 'Command wheel',
  purpose: 'Contextual actions for what is on screen',
  placement: 'command palette',
  segments: [
    { id: 'new', label: 'New note', tone: 'blue' },
    { id: 'search', label: 'Search', tone: 'ivory' },
    { id: 'export', label: 'Export as PDF', tone: 'coral' },
    { id: 'settings', label: 'Settings', tone: 'blueSoft' },
  ],
};

export const moneyWheel: WheelDefinition = {
  id: 'money',
  name: 'Money wheel',
  purpose: 'Where the month went',
  placement: 'money',
  segments: [
    { id: 'food', label: 'Food', tone: 'coral' },
    { id: 'travel', label: 'Travel', tone: 'blue' },
    { id: 'study', label: 'Study', tone: 'yellow' },
    { id: 'bills', label: 'Bills', tone: 'blueSoft' },
    { id: 'other', label: 'Everything else', tone: 'ivory' },
  ],
};

export const templateWheel: WheelDefinition = {
  id: 'template',
  name: 'Template wheel',
  purpose: 'Start from a template',
  placement: 'editor',
  segments: [
    { id: 'class', label: 'Class notes', tone: 'blue' },
    { id: 'assignment', label: 'Assignment', tone: 'coral' },
    { id: 'revision', label: 'Revision sheet', tone: 'yellow' },
    { id: 'lab', label: 'Lab record', tone: 'leaf' },
  ],
};

/** Every wheel, in the order the Brand Bible lists them. */
export const WHEELS: readonly WheelDefinition[] = [
  workspaceWheel,
  focusWheel,
  calendarWheel,
  habitWheel,
  colourWheel,
  arenaWheel,
  productivityWheel,
  commandWheel,
  moneyWheel,
  templateWheel,
] as const;

export function getWheel(id: string): WheelDefinition | undefined {
  return WHEELS.find((w) => w.id === id);
}
