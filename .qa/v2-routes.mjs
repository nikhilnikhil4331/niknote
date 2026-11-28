// Walk every rebuilt desktop route in both studios and record what
// actually renders: shell presence, overflow, leftover light surfaces,
// and any console error that is not a blocked network request.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = '.qa/v2/routes';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:5173';
const ROUTES = [
  ['notebooks', '/notebooks'],
  ['tasks', '/tasks'],
  ['calendar', '/calendar'],
  ['focus', '/focus'],
  ['templates', '/templates'],
  ['shared', '/shared'],
  ['trash', '/trash'],
];

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

async function shot(route, name, theme) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await page.evaluateOnNewDocument((t) => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
      localStorage.setItem('niknote.workspace.theme', t);
    } catch { /* blocked */ }
  }, theme);
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 5200));
  await page.evaluate(() => {
    const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
      .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
    (pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i) || pick(/^\s*×\s*$/))?.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: `${OUT}/${name}-${theme}.png` });
  const probe = await page.evaluate(() => {
    const shell = document.querySelector('.nik-desktop');
    const doc = document.documentElement;
    const dark = doc.classList.contains('dark');
    const leftovers = dark ? [...(shell?.querySelectorAll('*') ?? [])].filter((el) => {
      const bg = getComputedStyle(el).backgroundColor;
      const m = bg.match(/rgba?\((\d+), (\d+), (\d+)/);
      if (!m) return false;
      const [r, g, b] = [+m[1], +m[2], +m[3]];
      const box = el.getBoundingClientRect();
      return r > 238 && g > 238 && b > 230 && box.width > 120 && box.height > 60;
    }).slice(0, 5).map((el) => `${el.tagName}.${(el.className || '').toString().slice(0, 46)}`) : [];
    return {
      shell: Boolean(shell),
      dark,
      overflowX: doc.scrollWidth - doc.clientWidth,
      h1: document.querySelector('h1')?.textContent?.trim().slice(0, 70) ?? null,
      crumbs: document.querySelector('.nd-crumb-page')?.textContent ?? null,
      navActive: document.querySelector('.nd-nav-item.is-active')?.textContent?.trim() ?? null,
      leftovers,
    };
  });
  await page.close();
  return { ...probe, errors };
}

const report = {};
for (const [name, route] of ROUTES) {
  report[name] = {};
  for (const theme of ['light', 'dark']) {
    report[name][theme] = await shot(route, name, theme);
  }
}
fs.writeFileSync(`${OUT}/audit.json`, JSON.stringify(report, null, 2));
await browser.close();

for (const [k, v] of Object.entries(report)) {
  for (const t of ['light', 'dark']) {
    const r = v[t];
    console.log(`${k.padEnd(10)} ${t.padEnd(5)} shell=${r.shell} ovf=${r.overflowX} nav=${(r.navActive || '-').slice(0, 18)} leftovers=${r.leftovers.length} err=${r.errors.length}`);
    if (r.leftovers.length) console.log('   leftovers:', r.leftovers.join(' | '));
    if (r.errors.length) console.log('   errors:', r.errors.join(' | ').slice(0, 240));
  }
}
