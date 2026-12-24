// ============================================================
// NikNote — wheel segment icons.
//
// The W1 wheel painted 11px labels on top of brand-coloured petals. On the
// 158px home dial that meant "AI assistant" broke into three lines, "Focus
// timer" spilled past the rim and "Templates" sat half on ivory and half on
// the outline — unreadable, which is exactly what the user reported.
//
// So the petal no longer carries text. It carries one icon, and the name
// lives in a launcher button underneath where it has room to breathe.
//
// Icons are keyed by segment id rather than declared in content/wheels.ts
// because a wheel is data (a name, a tone, a route) and an icon is a drawing
// decision. Keeping them here means the ten wheels stay free of JSX, and a
// segment with no icon still renders — it just falls back to a dot, which is
// the same shape the legend uses for its colour key.
// ============================================================

import type { LucideIcon } from 'lucide-react';
import {
  CalendarDays,
  Download,
  Flame,
  LayoutTemplate,
  PenLine,
  Search,
  Sparkles,
  SquareCheck,
  SquarePen,
  Timer,
  Upload,
  type LucideProps,
} from 'lucide-react';

/**
 * Icon per segment id. Every id in content/wheels.ts that can reach the
 * visible wheel is listed; the rest fall back to a dot.
 */
const SEGMENT_ICONS: Record<string, LucideIcon> = {
  // workspace
  write: PenLine,
  ai: Sparkles,
  tasks: SquareCheck,
  calendar: CalendarDays,
  focus: Timer,
  habits: Flame,
  templates: LayoutTemplate,
  upload: Upload,
  // focus durations
  p25: Timer,
  p45: Timer,
  p60: Timer,
  p90: Timer,
  // calendar ranges
  today: CalendarDays,
  tomorrow: CalendarDays,
  week: CalendarDays,
  month: CalendarDays,
  // weekdays
  mon: CalendarDays,
  tue: CalendarDays,
  wed: CalendarDays,
  thu: CalendarDays,
  fri: CalendarDays,
  sat: CalendarDays,
  sun: CalendarDays,
  // arena modes
  explain: Sparkles,
  quiz: SquareCheck,
  code: SquarePen,
  plan: LayoutTemplate,
  // command palette
  new: PenLine,
  search: Search,
  export: Download,
  settings: LayoutTemplate,
};

export interface SegmentIconProps extends LucideProps {
  /** Segment id from content/wheels.ts. */
  segmentId: string;
}

/** The icon for a segment, or null when the wheel has no drawing for it. */
export function segmentIcon(segmentId: string): LucideIcon | null {
  return SEGMENT_ICONS[segmentId] ?? null;
}

/**
 * Renders a segment's icon. Returns null when there is none, so callers can
 * fall back to their own marker rather than shipping a generic glyph that
 * claims to mean something.
 */
export function SegmentIcon({ segmentId, ...props }: SegmentIconProps) {
  const Icon = SEGMENT_ICONS[segmentId];
  if (!Icon) return null;
  return <Icon {...props} />;
}
