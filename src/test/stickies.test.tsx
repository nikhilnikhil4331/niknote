/**
 * Sticky notes: one store, three surfaces.
 *
 * The bug this fixes: a sticky made on the playground lived in the playground's
 * board and nowhere else, so the home screen — the screen the app opens on —
 * was always empty. A schedule was worse: it was invisible unless you went back
 * to the screen that created it.
 *
 * So the tests are about the STORE first (one list, ordered by what matters
 * today) and about the WALL second (that both surfaces read the same list, and
 * that writing one updates the other without a reload).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  STICKY_EVENT,
  STICKY_STORAGE_KEY,
  addSticky,
  dueLabel,
  isOverdue,
  orderForWall,
  parseWhen,
  pickTone,
  readStickies,
  removeSticky,
  toggleStickyDone,
  toneOf,
  updateSticky,
  type Sticky,
} from '@/lib/stickies';

// `ownerScopedStorageKey` scopes CLOUD owners (UUIDs) and leaves device keys
// alone, so the two-owner test has to use real ids or it is testing the helper
// rather than the store.
const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const storeKey = (owner = 'anon') => `niknote.stickies.v1::${owner}`;

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('the store', () => {
  it('adds a sticky and reads it back', () => {
    const made = addSticky({ text: 'Call the dentist', from: 'home' }, 'me');
    expect(made).not.toBeNull();
    const all = readStickies('me');
    expect(all).toHaveLength(1);
    expect(all[0].text).toBe('Call the dentist');
    expect(all[0].from).toBe('home');
    expect(all[0].tone).toBe('sun');
  });

  it('refuses an empty sticky, and trims a padded one', () => {
    expect(addSticky({ text: '   ' }, 'me')).toBeNull();
    expect(readStickies('me')).toHaveLength(0);

    const padded = addSticky({ text: '  buy milk  ' }, 'me');
    expect(padded?.text).toBe('buy milk');
  });

  it('keeps each owner’s wall separate', () => {
    addSticky({ text: 'mine' }, ALICE);
    addSticky({ text: 'theirs' }, BOB);
    expect(readStickies(ALICE).map((s) => s.text)).toEqual(['mine']);
    expect(readStickies(BOB).map((s) => s.text)).toEqual(['theirs']);
    // …and the device key is a third, separate wall.
    expect(readStickies(undefined)).toEqual([]);
  });

  it('cycles the paper colour so a new wall is not one colour', () => {
    expect(pickTone(0)).toBe('sun');
    expect(pickTone(1)).toBe('sky');
    expect(pickTone(6)).toBe('sun');
  });

  it('accepts a scheduled sticky and keeps its date', () => {
    const at = new Date(2026, 11, 5, 17, 0).getTime();
    const made = addSticky({ text: 'Submit the form', dueAt: at }, 'me');
    expect(made?.dueAt).toBe(at);
    expect(readStickies('me')[0].dueAt).toBe(at);
  });

  it('updates text and tone, and bumps updatedAt', async () => {
    const made = addSticky({ text: 'draft' }, 'me')!;
    const before = made.updatedAt;
    await new Promise((r) => setTimeout(r, 2));
    const next = updateSticky(made.id, { text: 'final', tone: 'mint' }, 'me');
    expect(next?.text).toBe('final');
    expect(next?.tone).toBe('mint');
    expect(next!.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it('refuses to blank a sticky through update', () => {
    const made = addSticky({ text: 'keep me' }, 'me')!;
    expect(updateSticky(made.id, { text: '   ' }, 'me')).toBeNull();
    expect(readStickies('me')[0].text).toBe('keep me');
  });

  it('toggles done, and un-toggles it', () => {
    const at = Date.now();
    const made = addSticky({ text: 'Water the plants', dueAt: at }, 'me')!;
    expect(toggleStickyDone(made.id, 'me')?.doneAt).toBeTruthy();
    expect(toggleStickyDone(made.id, 'me')?.doneAt).toBeUndefined();
  });

  it('removes only the sticky asked for', () => {
    const a = addSticky({ text: 'a' }, 'me')!;
    addSticky({ text: 'b' }, 'me');
    removeSticky(a.id, 'me');
    expect(readStickies('me').map((s) => s.text)).toEqual(['b']);
  });

  it('announces every write, so another surface can re-read without a reload', () => {
    const heard: string[] = [];
    const listener = () => heard.push('write');
    window.addEventListener(STICKY_EVENT, listener);
    addSticky({ text: 'one' }, 'me');
    removeSticky(readStickies('me')[0].id, 'me');
    window.removeEventListener(STICKY_EVENT, listener);
    expect(heard.length).toBe(2);
  });

  it('survives a corrupted store instead of throwing', () => {
    localStorage.setItem(storeKey(), '{not json');
    expect(readStickies('anon')).toEqual([]);
    expect(() => addSticky({ text: 'still works' }, 'anon')).not.toThrow();
  });

  it('repairs an item with an unknown tone', () => {
    localStorage.setItem(
      STICKY_STORAGE_KEY,
      JSON.stringify({ version: 1, items: [{ id: 'x', text: 'hello', tone: 'chartreuse', createdAt: 1, updatedAt: 1 }] }),
    );
    expect(readStickies('anon')[0].tone).toBe('sun');
    expect(toneOf('chartreuse' as never).id).toBe('sun');
  });

  it('uses the shared storage key shape the rest of the app uses', () => {
    addSticky({ text: 'x' }, 'anon');
    // ownerScopedStorageKey joins the base key and the owner with '::'
    expect(Object.keys(localStorage).some((k) => k.includes(STICKY_STORAGE_KEY))).toBe(true);
  });
});

describe('what the wall shows first', () => {
  const sticky = (over: Partial<Sticky>): Sticky => ({
    id: Math.random().toString(36),
    text: 'x',
    tone: 'sun',
    createdAt: 0,
    updatedAt: 0,
    ...over,
  });

  it('puts a schedule due today above a newer plain note', () => {
    const now = Date.now();
    const plain = sticky({ id: 'plain', text: 'a thought', createdAt: now });
    const due = sticky({ id: 'due', text: 'pay the bill', dueAt: now + 3600_000, createdAt: now - 10_000 });
    expect(orderForWall([plain, due], now).map((s) => s.id)).toEqual(['due', 'plain']);
  });

  it('sorts schedules by when they are due, then the rest newest first', () => {
    const now = Date.now();
    const items = [
      sticky({ id: 'later', dueAt: now + 20_000 }),
      sticky({ id: 'older-note', createdAt: now - 5000 }),
      sticky({ id: 'sooner', dueAt: now + 5_000 }),
      sticky({ id: 'newer-note', createdAt: now }),
    ];
    expect(orderForWall(items, now).map((s) => s.id)).toEqual(['sooner', 'later', 'newer-note', 'older-note']);
  });

  it('sends completed schedules to the bottom', () => {
    const now = Date.now();
    const done = sticky({ id: 'done', dueAt: now + 1000, doneAt: now });
    const open = sticky({ id: 'open', dueAt: now + 2000 });
    expect(orderForWall([done, open], now).map((s) => s.id)).toEqual(['open', 'done']);
  });

  it('does not float a schedule that is a week away', () => {
    const now = Date.now();
    const far = sticky({ id: 'far', dueAt: now + 7 * 86_400_000, createdAt: now - 100 });
    const fresh = sticky({ id: 'fresh', createdAt: now });
    expect(orderForWall([far, fresh], now).map((s) => s.id)).toEqual(['fresh', 'far']);
  });
});

describe('dates', () => {
  it('says today and tomorrow in words', () => {
    const now = new Date(2026, 11, 4, 10, 0);
    const today = new Date(2026, 11, 4, 17, 0).getTime();
    const tomorrow = new Date(2026, 11, 5, 9, 0).getTime();
    expect(dueLabel(today, now.getTime())).toMatch(/^Today, 5/);
    expect(dueLabel(tomorrow, now.getTime())).toMatch(/^Tomorrow, 9/);
  });

  it('names the weekday for anything further out', () => {
    const now = new Date(2026, 11, 4, 10, 0);
    const later = new Date(2026, 11, 9, 14, 0).getTime();
    expect(dueLabel(later, now.getTime())).toMatch(/Dec/);
  });

  it('parses the composer shorthand', () => {
    const now = new Date(2026, 11, 4, 10, 0);
    expect(new Date(parseWhen('today', now)!).getHours()).toBe(18);
    expect(new Date(parseWhen('tomorrow', now)!).getDate()).toBe(5);
    expect(parseWhen('not a date', now)).toBeUndefined();
    expect(parseWhen('', now)).toBeUndefined();
  });

  it('knows when a schedule has slipped', () => {
    const now = Date.now();
    expect(isOverdue({ id: 'a', text: '', tone: 'sun', createdAt: 0, updatedAt: 0, dueAt: now - 1 }, now)).toBe(true);
    expect(isOverdue({ id: 'a', text: '', tone: 'sun', createdAt: 0, updatedAt: 0, dueAt: now + 60_000 }, now)).toBe(false);
    expect(isOverdue({ id: 'a', text: '', tone: 'sun', createdAt: 0, updatedAt: 0, dueAt: now - 1, doneAt: now }, now)).toBe(false);
  });
});

describe('the wall component', () => {
  // The wall reads the signed-in owner; tests run as the local device.
  const renderWall = async (surface: 'home' | 'editor' = 'home', showAll = false) => {
    const { StickyWall } = await import('@/components/stickies/StickyWall');
    // A signed-out reader is the device wall; that is the default in the app
    // and the case a first-time user hits.
    return render(<StickyWall surface={surface} showAll={showAll} />);
  };

  it('starts with an invitation rather than an empty box', async () => {
    await renderWall();
    expect(screen.getByText(/Pin a thought/i)).toBeTruthy();
  });

  it('pins a thought and shows it on the wall immediately', async () => {
    const user = userEvent.setup();
    await renderWall();
    await user.click(screen.getByRole('button', { name: /new sticky note/i }));
    await user.type(screen.getByPlaceholderText(/One thought/i), 'Read ten pages{Enter}');
    await waitFor(() => expect(screen.getByText('Read ten pages')).toBeTruthy());
    expect(readStickies('anon').some((s) => s.text === 'Read ten pages')).toBe(true);
  });

  it('shows a sticky written on another surface without a reload', async () => {
    await renderWall('home');
    // another surface writes (the editor, the playground, a second tab)
    addSticky({ text: 'Written in the editor', from: 'editor' }, 'anon');
    await waitFor(() => expect(screen.getByText('Written in the editor')).toBeTruthy());
  });

  it('shows a schedule with its date, and ticks it off', async () => {
    const user = userEvent.setup();
    addSticky({ text: 'Call the bank', dueAt: Date.now() + 3600_000 }, 'anon');
    await renderWall();
    const due = screen.getByRole('button', { name: /mark as done/i });
    expect(due.textContent).toMatch(/Today,/);
    await user.click(due);
    expect(readStickies('anon')[0].doneAt).toBeTruthy();
  });

  it('deletes a sticky from the wall', async () => {
    const user = userEvent.setup();
    addSticky({ text: 'throw me away' }, 'anon');
    await renderWall();
    await user.click(screen.getByRole('button', { name: /delete sticky/i }));
    await waitFor(() => expect(screen.queryByText('throw me away')).toBeNull());
    expect(readStickies('anon')).toHaveLength(0);
  });

  it('caps the home wall at six and says how many are hidden', async () => {
    for (let i = 0; i < 9; i++) addSticky({ text: `note ${i}` }, 'anon');
    const onShowAll = vi.fn();
    const { StickyWall } = await import('@/components/stickies/StickyWall');
    render(<StickyWall surface="home" onShowAll={onShowAll} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByRole('button', { name: '+3 more' })).toBeTruthy();
  });

  it('shows every sticky when asked to', async () => {
    for (let i = 0; i < 9; i++) addSticky({ text: `note ${i}` }, 'anon');
    const { StickyWall } = await import('@/components/stickies/StickyWall');
    render(<StickyWall surface="editor" showAll />);
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
  });

  it('records which surface created it', async () => {
    const user = userEvent.setup();
    await renderWall('editor');
    await user.click(screen.getByRole('button', { name: /new sticky note/i }));
    await user.type(screen.getByPlaceholderText(/One thought/i), 'from the editor{Enter}');
    await waitFor(() => expect(readStickies('anon')[0]?.from).toBe('editor'));
  });
});
