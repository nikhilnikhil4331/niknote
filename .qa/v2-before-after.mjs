// Captures the SAME routes from the pre-2.0 baseline (:5174, worktree at the
// base commit) and the shipped 2.0 build (:5173) so the comparison is real.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = 'docs/screenshots/v2/_before';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5174';

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const ROUTES = [
  ['home-light', '/home', 'light'],
  ['home-dark', '/home', 'dark'],
  ['notes-light', '/notebooks', 'light'],
  ['tasks-dark', '/tasks', 'dark'],
  ['analytics-light', '/home', 'light', true],
];

for (const [name, route, theme, scrolled] of ROUTES) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await page.evaluateOnNewDocument((t) => {
    try {
      localStorage.clear();
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false }));
      localStorage.setItem('niknote.workspace.theme', t);
      localStorage.setItem('theme', t);
      // Same deterministic guest + notes as the 2.0 set, so only the UI differs.
      localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({
        id: 'local-guest-qa-seed', aud: 'authenticated', role: 'authenticated', email: '',
        app_metadata: { provider: 'local_guest', providers: ['local_guest'] },
        user_metadata: { full_name: 'Guest', is_guest: true, is_local_guest: true },
        is_anonymous: true, created_at: '2026-01-05T09:00:00.000Z',
      }));
      const iso = (d) => new Date(Date.now() - d * 86400000).toISOString();
      localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([
        { id: 'd1', title: 'Photosynthesis — unit 4', blocks: [{ id: 'b', type: 'text', content: 'Light reactions happen in the thylakoid membrane. Chlorophyll absorbs 430 and 662 nm.' }], created_at: iso(1), updated_at: iso(0), _ownerId: 'local-guest-qa-seed' },
        { id: 'd2', title: 'Physics: rotational motion', blocks: [{ id: 'b', type: 'text', content: 'Moment of inertia for a solid cylinder is ½MR². Angular momentum stays conserved.' }], created_at: iso(2), updated_at: iso(0), _ownerId: 'local-guest-qa-seed' },
        { id: 'd3', title: 'Weekly review', blocks: [{ id: 'b', type: 'text', content: 'Wins: finished two chapters. Next week: kinematics + integrals.' }], created_at: iso(3), updated_at: iso(1), _ownerId: 'local-guest-qa-seed' },
      ]));
      localStorage.setItem('niknote.local-notes.legacy-owner.v1', 'local-guest-qa-seed');
    } catch { /* ignore */ }
  }, theme);
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 2600));
  if (scrolled) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.45));
    await new Promise((r) => setTimeout(r, 900));
  }
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('before:', name);
  await page.close();
}
await browser.close();
