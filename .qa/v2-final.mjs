// Final delivery captures for NikNote 2.0 — written to docs/screenshots/v2.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = 'docs/screenshots/v2';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:5173';

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

async function open(route, { w = 1440, h = 900, theme = 'light', mobile = false, seed = null, sidebar = null, scale = 1.5 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: scale });
  await page.evaluateOnNewDocument(({ theme, seed, sidebar }) => {
    try {
      // Pages share one browser profile, so every capture starts from a clean
      // slate instead of inheriting the previous capture's seeded workspace.
      for (const key of [
        'niknote.desktop.tasks.v1', 'niknote.desktop.habits.v1',
        'niknote.desktop.focusSessions.v1', 'niknote.desktop.noteMeta.v1',
        'niknote.mobile.notebooks.v1', 'niknote.notes.v1',
        'niknote.local-notes.legacy-owner.v1', 'niknote.desktop.sidebar',
      ]) localStorage.removeItem(key);
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
      // Sign the QA visit in as an offline guest so the workspace owns real,
      // owner-scoped device notes (the same identity real guests get locally).
      localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({
        id: 'local-guest-qa-seed', aud: 'authenticated', role: 'authenticated', email: '',
        app_metadata: { provider: 'local_guest', providers: ['local_guest'] },
        user_metadata: { full_name: 'Guest', is_guest: true, is_local_guest: true },
        is_anonymous: true, created_at: '2026-01-05T09:00:00.000Z',
      }));
      localStorage.setItem('niknote.workspace.theme', theme);
      if (sidebar !== null) localStorage.setItem('niknote.desktop.sidebar', JSON.stringify(sidebar));
      if (seed) {
        for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
        // Device notes are owner-scoped: stamp them with the QA guest above so
        // the workspace renders real note cards instead of placeholder bars.
        const owner = 'local-guest-qa-seed';
        const rows = (seed.__notes || []).map((d) => ({ ...d, _ownerId: owner }));
        localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify(rows));
        localStorage.setItem('niknote.local-notes.legacy-owner.v1', owner);
      }
    } catch { /* blocked */ }
  }, { theme, seed, sidebar });
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 2600));
  return page;
}

const today = new Date();
const k = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const iso = (daysAgo) => { const d = new Date(); d.setDate(d.getDate() - daysAgo); return d.toISOString(); };

// A small but real seeded workspace so the screenshots show actual content
// (the empty state gets its own capture).
const days = {};
for (let i = 0; i < 22; i++) days[k(new Date(Date.now() - i * 86400000))] = 1;
const NOTE_DRAFTS = [
  { id: 'd1', title: 'Photosynthesis — unit 4', blocks: [{ id: 'b', type: 'text', content: 'Light reactions happen in the thylakoid membrane. Chlorophyll absorbs 430 and 662 nm.' }], created_at: iso(1), updated_at: iso(0) },
  { id: 'd2', title: 'Physics: rotational motion', blocks: [{ id: 'b', type: 'text', content: 'Moment of inertia for a solid cylinder is ½MR². Angular momentum stays conserved.' }], created_at: iso(2), updated_at: iso(0) },
  { id: 'd3', title: 'Weekly review', blocks: [{ id: 'b', type: 'text', content: 'Wins: finished two chapters. Next week: kinematics + integrals.' }], created_at: iso(3), updated_at: iso(1) },
  { id: 'd4', title: 'Integrals cheat sheet', blocks: [{ id: 'b', type: 'text', content: 'Substitution, by parts, partial fractions — worked examples.' }], created_at: iso(5), updated_at: iso(2) },
  { id: 'd5', title: 'Reading list', blocks: [{ id: 'b', type: 'text', content: 'Atomic Habits · Deep Work · The Molecule of More' }], created_at: iso(8), updated_at: iso(4) },
];
const seed = {
  'niknote.desktop.tasks.v1': [
    { id: 't1', title: 'Revise photosynthesis diagram', status: 'todo', due: k(today), tag: 'Study', time: '09:30', priority: 'high', createdAt: iso(1) },
    { id: 't2', title: 'Finish maths problem set', status: 'doing', due: k(today), tag: 'Study', priority: 'normal', createdAt: iso(1) },
    { id: 't3', title: 'Call the library about the reserve book', status: 'todo', due: k(today), tag: 'Personal', priority: 'low', createdAt: iso(1) },
    { id: 't4', title: 'Send internship email', status: 'done', due: k(today), tag: 'Work', doneAt: iso(0), createdAt: iso(2) },
    { id: 't5', title: 'Plan the week', status: 'todo', due: k(new Date(Date.now() + 86400000)), tag: 'Personal', createdAt: iso(1) },
  ],
  'niknote.desktop.habits.v1': [
    { id: 'h1', name: 'Read 20 pages', emoji: '', color: '#3f7f52', target: 7, unit: 'days', days },
    { id: 'h2', name: 'Deep work 1h', emoji: '', color: '#3285ed', target: 6, unit: 'days', days: Object.fromEntries(Object.entries(days).slice(0, 15)) },
    { id: 'h3', name: 'Walk 5k', emoji: '', color: '#c0445c', target: 5, unit: 'days', days: Object.fromEntries(Object.entries(days).slice(2, 12)) },
    { id: 'h4', name: 'Journal', emoji: '', color: '#a58200', target: 7, unit: 'days', days: Object.fromEntries(Object.entries(days).slice(0, 9)) },
  ],
  'niknote.desktop.focusSessions.v1': [
    { id: 's1', kind: 'pomodoro', startedAt: iso(0), durationSec: 1500, category: 'Study', taskTitle: 'Revise photosynthesis diagram', phase: 'focus' },
    { id: 's2', kind: 'pomodoro', startedAt: iso(0), durationSec: 1500, category: 'Study', phase: 'focus' },
    { id: 's3', kind: 'timer', startedAt: iso(1), durationSec: 2700, category: 'Work', phase: 'focus' },
    { id: 's4', kind: 'pomodoro', startedAt: iso(2), durationSec: 1500, category: 'Reading', phase: 'focus' },
    { id: 's5', kind: 'pomodoro', startedAt: iso(3), durationSec: 3000, category: 'Study', phase: 'focus' },
    { id: 's6', kind: 'timer', startedAt: iso(4), durationSec: 1500, category: 'Personal', phase: 'focus' },
    { id: 's7', kind: 'pomodoro', startedAt: iso(5), durationSec: 2400, category: 'Study', phase: 'focus' },
  ],
  'niknote.desktop.noteMeta.v1': { d2: { pinned: true, favorite: true } },
  __notes: NOTE_DRAFTS,
};

/** Notes are owner-scoped to the random guest id the app mints on first run. */
async function seedNotes(page) {
  // Notes are owner-scoped to the active workspace id, so stamp the drafts with
  // the same deterministic guest the QA session is signed in as.
  return page.evaluate((drafts) => {
    const owner = JSON.parse(localStorage.getItem('niknote.offline.guest.v1') || '{}')?.id || null;
    if (!owner) return null;
    const rows = drafts.map((d) => ({ ...d, blocks: d.blocks, _ownerId: owner }));
    try { localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify(rows)); } catch { /* quota */ }
    try { localStorage.setItem('niknote.local-notes.legacy-owner.v1', owner); } catch { /* ignore */ }
    return owner;
  }, NOTE_DRAFTS);
}

async function shoot(name, route, opts) {
  const page = await open(route, opts);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.close();
}

// ---- home: light, dark, empty, collapsed ----
await shoot('01-home-light', '/home', { theme: 'light', seed });
await shoot('02-home-dark', '/home', { theme: 'dark', seed });
await shoot('03-home-empty-light', '/home', { theme: 'light' });
await shoot('04-home-collapsed', '/home', { theme: 'light', seed, sidebar: true });

// ---- scrolled analytics (light + dark) ----
for (const [name, theme] of [['05-home-analytics-light', 'light'], ['06-home-analytics-dark', 'dark']]) {
  const page = await open('/home', { theme, seed });
  await page.evaluate(() => { document.querySelector('.nk-analytics')?.scrollIntoView({ block: 'center' }); });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.close();
}

// ---- workspace tools ----
await shoot('07-notes-light', '/notebooks', { theme: 'light', seed });
await shoot('08-notes-dark', '/notebooks', { theme: 'dark', seed });
await shoot('09-tasks-light', '/tasks', { theme: 'light', seed });
await shoot('10-tasks-dark', '/tasks', { theme: 'dark', seed });
await shoot('11-calendar-light', '/calendar', { theme: 'light', seed });
await shoot('12-focus-light', '/focus', { theme: 'light', seed });
await shoot('13-focus-dark', '/focus', { theme: 'dark', seed });
await shoot('14-templates-light', '/templates', { theme: 'light', seed });
await shoot('15-templates-dark', '/templates', { theme: 'dark', seed });
await shoot('16-trash-empty-light', '/trash', { theme: 'light', seed });

// ---- surfaces that carry the brand language ----
{
  const page = await open('/home', { theme: 'light', seed });
  await page.evaluate(() => document.querySelector('[data-theme-pref]')?.click());
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: `${OUT}/17-theme-switcher.png` });
  await page.keyboard.press('Escape');
  await new Promise((r) => setTimeout(r, 400));
  // "New" quick-create: the header split button, not the appearance trigger.
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.nd-cmdbar-actions button')]
      .find((b) => (b.textContent || '').trim().startsWith('New'));
    btn?.click();
  });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: `${OUT}/18-quick-create.png` });
  await page.close();
}
{
  const page = await open('/home', { theme: 'dark', seed });
  await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control');
  await new Promise((r) => setTimeout(r, 700));
  await page.keyboard.type('photo');
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: `${OUT}/19-command-palette-dark.png` });
  await page.close();
}

// ---- mobile is untouched (proof, not a redesign target) ----
await shoot('20-mobile-390', '/home', { w: 390, h: 844, mobile: true, theme: 'light', seed, scale: 2 });

await browser.close();
console.log('captured', fs.readdirSync(OUT).length, 'files into', OUT);
