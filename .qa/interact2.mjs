// Behavioural audit: actually click the primary flows and see what happens.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

const BASE = 'http://localhost:5173';
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const mk = async (theme = 'light') => {
  const p = await browser.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.evaluateOnNewDocument((t) => {
    localStorage.clear();
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false }));
    localStorage.setItem('niknote.workspace.theme', t);
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({
      id: 'local-guest-qa', aud: 'authenticated', role: 'authenticated', email: '',
      app_metadata: { provider: 'local_guest', providers: ['local_guest'] },
      user_metadata: { full_name: 'Guest', is_guest: true, is_local_guest: true },
      is_anonymous: true, created_at: '2026-01-05T09:00:00.000Z',
    }));
  }, theme);
  return p;
};

const results = [];
const log = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

// 1. Note creation end-to-end
{
  const p = await mk();
  await p.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem('niknote.mobile.notebooks.v1') || '[]').length);
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /write a note|new note/i.test(x.textContent || ''));
    b?.click();
  });
  await new Promise((r) => setTimeout(r, 1500));
  const after = await p.evaluate(() => JSON.parse(localStorage.getItem('niknote.mobile.notebooks.v1') || '[]').length);
  log('Create note from dashboard', after > before, `${before} → ${after} notes`);
  await p.close();
}

// 2. Task add via dashboard event
{
  const p = await mk();
  await p.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem('niknote.desktop.tasks.v1') || '[]').length);
  const clicked = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /add a task/i.test(x.textContent || ''));
    if (!b) return false;
    b.click();
    return true;
  });
  await new Promise((r) => setTimeout(r, 1200));
  const state = await p.evaluate(() => ({
    input: !!document.querySelector('input[placeholder*="task" i], textarea[placeholder*="task" i]'),
    tasks: JSON.parse(localStorage.getItem('niknote.desktop.tasks.v1') || '[]').length,
  }));
  log('Add task opens a real composer', clicked && (state.input || state.tasks > before), JSON.stringify(state));
  await p.close();
}

// 3. Timer start / pause
{
  const p = await mk();
  await p.goto(`${BASE}/focus`, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  const r = await p.evaluate(async () => {
    const play = [...document.querySelectorAll('button')].find((b) => /start|play/i.test(b.getAttribute('aria-label') || b.title || ''));
    if (!play) return { found: false };
    play.click();
    await new Promise((x) => setTimeout(x, 1600));
    const txt = document.body.innerText;
    return { found: true, running: /24:5\d|25:0\d|pause/i.test(txt), sample: txt.match(/\d\d:\d\d/)?.[0] };
  });
  log('Focus timer starts and counts down', r.found && r.running, JSON.stringify(r));
  await p.close();
}

// 4. Command palette: opens, searches, opens a note
{
  const p = await mk();
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([
      { id: 'n1', title: 'Palette Probe Note', blocks: [{ id: 'b', type: 'text', content: 'hello' }], created_at: new Date().toISOString(), updated_at: new Date().toISOString(), _ownerId: 'local-guest-qa' },
    ]));
    localStorage.setItem('niknote.local-notes.legacy-owner.v1', 'local-guest-qa');
  });
  await p.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control');
  await new Promise((r) => setTimeout(r, 700));
  const open = await p.evaluate(() => !!document.querySelector('.nd-cmd-backed'));
  await p.keyboard.type('palette');
  await new Promise((r) => setTimeout(r, 700));
  const hits = await p.evaluate(() => [...document.querySelectorAll('.nd-cmd-item, [role="option"]')].map((e) => e.textContent.trim().slice(0, 50)));
  log('⌘K palette finds real content', open && hits.some((h) => /palette probe/i.test(h)), JSON.stringify(hits.slice(0, 3)));
  await p.close();
}

// 5. Theme switch persists across reload
{
  const p = await mk();
  await p.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  await p.evaluate(() => document.querySelector('[data-theme-pref]')?.click());
  await new Promise((r) => setTimeout(r, 400));
  const picked = await p.evaluate(() => {
    const opt = [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => /midnight/i.test(b.textContent || ''));
    opt?.click();
    return !!opt;
  });
  await new Promise((r) => setTimeout(r, 600));
  await p.reload({ waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 2000));
  const dark = await p.evaluate(() => document.documentElement.classList.contains('dark'));
  log('Theme switch persists after reload', picked && dark, `dark=${dark}`);
  await p.close();
}

// 6. Mobile nav: bottom tabs route correctly
{
  const p = await mk();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2500));
  const nav = await p.evaluate(() => {
    const items = [...document.querySelectorAll('.nn-mobile nav button, .nn-mobile nav a, nav[class*="nn-"] button, nav[class*="nn-"] a')];
    return { count: items.length, labels: items.map((b) => (b.textContent || '').trim().slice(0, 14)).filter(Boolean) };
  });
  log('Mobile bottom nav present', nav.count >= 4, JSON.stringify(nav));
  await p.close();
}

console.log('\n' + results.filter((r) => r.ok).length + '/' + results.length + ' behaviour checks passed');
await browser.close();
