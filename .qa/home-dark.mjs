// The app's dark mode is driven by `useMobileAppearance` on the phone shell
// (the desktop shell deliberately has no theme toggle). So the dark capture is
// taken the only way a person can reach it: phone viewport, tap "Dark".
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = '.qa/home-screen';
const BASE = process.env.BASE || 'http://localhost:5173';
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.evaluateOnNewDocument(() => {
  try {
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({
      essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString(),
    }));
    localStorage.setItem('niknote_optional_analytics', 'declined');
  } catch { /* storage blocked */ }
});
await page.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 5200));

await page.evaluate(() => {
  const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
    .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
  (pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i))?.click();
});
await new Promise((r) => setTimeout(r, 900));

// Tap the app's own Dark control.
const tapped = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button, [role="button"], [role="radio"]')]
    .find((el) => /^dark$/i.test((el.textContent || '').trim()));
  if (!btn) return false;
  btn.click();
  return true;
});
await new Promise((r) => setTimeout(r, 1500));

const state = await page.evaluate(() => ({
  tappedDark: null,
  htmlClass: document.documentElement.className,
  stored: localStorage.getItem('theme'),
  bodyBg: getComputedStyle(document.body).backgroundColor,
  shellBg: (() => {
    const el = document.querySelector('.nn-mobile, [data-theme]');
    return el ? { tag: el.tagName, cls: el.className, attr: el.getAttribute('data-theme'), bg: getComputedStyle(el).backgroundColor } : null;
  })(),
}));

await page.screenshot({ path: `${OUT}/home-mobile-dark.png` });
await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 0.85, behavior: 'instant' }));
await new Promise((r) => setTimeout(r, 1100));
await page.screenshot({ path: `${OUT}/home-mobile-dark-scroll1.png` });

await browser.close();
fs.writeFileSync(`${OUT}/dark.json`, JSON.stringify({ tapped, ...state }, null, 2));
console.log(JSON.stringify({ tapped, ...state }, null, 2));
