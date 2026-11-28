// Theme contract: does the choice survive a real reload, and does
// System follow the OS? The page is only ever driven through its UI.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const BASE = process.env.BASE || 'http://localhost:5173';

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.evaluateOnNewDocument(() => {
  try {
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
  } catch { /* blocked */ }
});
await page.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 6500));
const dismiss = () => page.evaluate(() => {
  const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
    .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
  (pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i))?.click();
});
await dismiss();
await new Promise((r) => setTimeout(r, 700));

const state = () => page.evaluate(() => ({
  dark: document.documentElement.classList.contains('dark'),
  studio: document.documentElement.dataset.nksStudio ?? null,
  pref: localStorage.getItem('niknote.workspace.theme'),
  legacy: localStorage.getItem('theme'),
}));

const out = {};

// start: whatever the OS says, no stored pref
out.initial = await state();

/** Pick a theme option through the real UI control. */
async function choose(label) {
  await page.evaluate(() => document.querySelector('[data-theme-pref]')?.click());
  await new Promise((r) => setTimeout(r, 250));
  await page.evaluate((l) => {
    const opt = [...document.querySelectorAll('[role="menuitemradio"]')]
      .find((el) => new RegExp(l, 'i').test(el.textContent || ''));
    opt?.click();
  }, label);
  await new Promise((r) => setTimeout(r, 450));
}

await choose('Midnight');
out.afterChooseDark = await state();

await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2200));
out.afterReload = await state();
await dismiss();
await new Promise((r) => setTimeout(r, 500));
await page.screenshot({ path: '.qa/v2/08-desktop-dark-reloaded.png' });

// axe in dark
await page.addScriptTag({ content: AXE });
out.axeDark = await page.evaluate(async () => {
  const res = await window.axe.run(document.querySelector('.nik-desktop'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  });
  return {
    violations: res.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) })),
    passes: res.passes.length,
  };
});

// system mode follows the OS live
await choose('System');
out.afterChooseSystem = await state();
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await new Promise((r) => setTimeout(r, 600));
out.systemOnLight = await state();
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await new Promise((r) => setTimeout(r, 600));
out.systemOnDark = await state();

await page.reload({ waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2200));
out.systemAfterReload = await state();

// back to Paper for screenshots
await dismiss();
await choose('Paper');
await new Promise((r) => setTimeout(r, 500));
out.finalPaper = await state();

fs.writeFileSync('.qa/v2/theme.json', JSON.stringify(out, null, 2));
await browser.close();
console.log(JSON.stringify(out, null, 2));
