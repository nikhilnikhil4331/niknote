// ============================================================
// Sticky notes — one store, three surfaces.
//
// A sticky is the lightest thing a person makes: a thought, a date, a nudge.
// The complaint that started this was that making one did not put it anywhere
// you would see it again — it lived inside the screen you created it on. So a
// sticky is stored once, at device level, and every surface reads the same
// list:
//
//   · the home screen, as the sticky wall
//   · the playground, as a board item you can drag
//   · the editor, as an inserted sticky block
//
// Storage is local-first and synchronous, like the rest of the app's
// device-level state. It is the SAME list the signed-in user sees because it is
// keyed by owner, the way money and habits already are.
// ============================================================

import { ownerScopedStorageKey } from '@/lib/ownerScopedStorage';

export const STICKY_STORAGE_KEY = 'niknote.stickies.v1';

/** The six paper colours. Same palette as the playground, so a sticky moved
 *  between surfaces does not change colour. */
export const STICKY_TONES = [
  { id: 'sun', label: 'Sun', fill: '#FFDF72', ink: '#171313' },
  { id: 'sky', label: 'Sky', fill: '#DCEAFF', ink: '#173A71' },
  { id: 'coral', label: 'Coral', fill: '#FFE4E1', ink: '#702938' },
  { id: 'mint', label: 'Mint', fill: '#E4F5EB', ink: '#165844' },
  { id: 'paper', label: 'Paper', fill: '#FFFDF5', ink: '#171313' },
  { id: 'lilac', label: 'Lilac', fill: '#EFE7FF', ink: '#3A2D63' },
] as const;

export type StickyTone = (typeof STICKY_TONES)[number]['id'];

export interface Sticky {
  id: string;
  text: string;
  tone: StickyTone;
  /** Epoch ms. Newest first on the wall. */
  createdAt: number;
  updatedAt: number;
  /**
   * A schedule is a sticky with a date. Keeping them in one store means the
   * home wall can show "Friday, 5pm — call home" next to a plain thought,
   * rather than making the reader check two screens.
   */
  dueAt?: number;
  /** A schedule that has been ticked off stays visible, faded, for the day. */
  doneAt?: number;
  /** Where it was made, so the wall can say so. */
  from?: 'home' | 'playground' | 'editor';
}

export interface StickyStore {
  version: 1;
  items: Sticky[];
}

const EMPTY: StickyStore = { version: 1, items: [] };

/** How many stickies the wall shows before it offers "all". */
export const STICKY_WALL_LIMIT = 6;

function key(ownerId?: string | null): string {
  return ownerScopedStorageKey(STICKY_STORAGE_KEY, ownerId ?? undefined);
}

function safeParse(raw: string | null): StickyStore {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as Partial<StickyStore>;
    if (!parsed || !Array.isArray(parsed.items)) return EMPTY;
    const items = parsed.items
      .filter((item): item is Sticky => !!item && typeof item.text === 'string' && typeof item.id === 'string')
      .map((item) => ({
        ...item,
        tone: (STICKY_TONES.some((t) => t.id === item.tone) ? item.tone : 'sun') as StickyTone,
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now(),
      }));
    return { version: 1, items };
  } catch {
    return EMPTY;
  }
}

export function readStickies(ownerId?: string | null): Sticky[] {
  if (typeof window === 'undefined') return [];
  try {
    return safeParse(window.localStorage.getItem(key(ownerId))).items;
  } catch {
    return [];
  }
}

export function writeStickies(items: Sticky[], ownerId?: string | null): void {
  if (typeof window === 'undefined') return;
  const store: StickyStore = { version: 1, items };
  try {
    window.localStorage.setItem(key(ownerId), JSON.stringify(store));
    // A same-tab change is not a storage event, and the home wall and the
    // playground are two components on two routes: without this the second one
    // keeps its stale copy until a reload.
    window.dispatchEvent(new CustomEvent(STICKY_EVENT, { detail: store }));
  } catch {
    /* quota or private mode: the caller keeps its in-memory copy */
  }
}

/** Fired on every write so any mounted surface can re-read. */
export const STICKY_EVENT = 'niknote:stickies';

/** A stable id that does not need a server: time + randomness. */
export function newStickyId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export interface NewSticky {
  text: string;
  tone?: StickyTone;
  dueAt?: number;
  from?: Sticky['from'];
}

/**
 * Create a sticky. Returns the item so a caller can select it immediately.
 *
 * Empty text is refused here rather than at the UI: an empty sticky is a blank
 * square on the wall with no way to tell it apart from a loading state.
 */
export function addSticky(input: NewSticky, ownerId?: string | null): Sticky | null {
  const text = input.text.trim();
  if (!text) return null;
  const now = Date.now();
  const sticky: Sticky = {
    id: newStickyId(),
    text,
    tone: input.tone ?? pickTone(readStickies(ownerId).length),
    createdAt: now,
    updatedAt: now,
    ...(input.dueAt ? { dueAt: input.dueAt } : {}),
    ...(input.from ? { from: input.from } : {}),
  };
  writeStickies([sticky, ...readStickies(ownerId)], ownerId);
  return sticky;
}

export function updateSticky(id: string, patch: Partial<Pick<Sticky, 'text' | 'tone' | 'dueAt' | 'doneAt'>>, ownerId?: string | null): Sticky | null {
  const items = readStickies(ownerId);
  const at = items.findIndex((s) => s.id === id);
  if (at < 0) return null;
  const next: Sticky = { ...items[at], ...patch, updatedAt: Date.now() };
  if (patch.text !== undefined && !patch.text.trim()) return null;
  if (patch.text !== undefined) next.text = patch.text.trim();
  if (patch.doneAt === undefined && 'doneAt' in patch) delete next.doneAt;
  items[at] = next;
  writeStickies(items, ownerId);
  return next;
}

export function removeSticky(id: string, ownerId?: string | null): void {
  writeStickies(readStickies(ownerId).filter((s) => s.id !== id), ownerId);
}

/** Ticking a scheduled sticky, or un-ticking it. */
export function toggleStickyDone(id: string, ownerId?: string | null): Sticky | null {
  const current = readStickies(ownerId).find((s) => s.id === id);
  if (!current) return null;
  return updateSticky(id, { doneAt: current.doneAt ? undefined : Date.now() }, ownerId);
}

/** Tone cycles through the palette so a wall of stickies is not one colour. */
export function pickTone(count: number): StickyTone {
  return STICKY_TONES[count % STICKY_TONES.length].id;
}

export function toneOf(id: StickyTone) {
  return STICKY_TONES.find((t) => t.id === id) ?? STICKY_TONES[0];
}

/**
 * The wall, in the order a person wants it:
 *
 *   1. schedules that are due or overdue and not done — these are the ones you
 *      must not miss, so they are first regardless of when they were written
 *   2. everything else, newest first
 *   3. completed schedules last, because they are history
 */
export function orderForWall(items: Sticky[], now = Date.now()): Sticky[] {
  const rank = (s: Sticky) => {
    if (s.doneAt) return 2;
    if (s.dueAt && s.dueAt <= now + 86_400_000) return 0; // due within a day
    return 1;
  };
  return [...items].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    // Within "due", earlier first; otherwise newest first.
    if (rank(a) === 0) return (a.dueAt ?? 0) - (b.dueAt ?? 0);
    return b.createdAt - a.createdAt;
  });
}

/** "Fri, 5:00 pm" — short enough for a sticky corner. */
export function dueLabel(dueAt: number, now = Date.now()): string {
  const d = new Date(dueAt);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow = tomorrow.toDateString() === d.toDateString();

  const time = d
    .toLocaleTimeString(undefined, { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined })
    .replace(/\s/g, ' ')
    .toLowerCase();

  if (sameDay) return `Today, ${time}`;
  if (isTomorrow) return `Tomorrow, ${time}`;
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}

/** Whether a schedule is past its time and still open. */
export function isOverdue(sticky: Sticky, now = Date.now()): boolean {
  return !!sticky.dueAt && !sticky.doneAt && sticky.dueAt < now;
}

/** Parse the "when" field of the composer: "" | "today" | "tomorrow" | ISO. */
export function parseWhen(value: string, now = new Date()): number | undefined {
  const v = value.trim().toLowerCase();
  if (!v) return undefined;
  if (v === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0).getTime();
  if (v === 'tomorrow') return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0).getTime();
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}
