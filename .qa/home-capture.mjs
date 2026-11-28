// Capture /home exactly as the live commit 6860863 renders it.
// Desktop 1440 (2x) + phone 390 (2x), light and dark, plus the full page.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = '.qa/home-screen';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:5173';

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

async function open(w, h, mobile, scheme) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
  // Answer the cookie banner up front so it does not sit over the workspace.
  await page.evaluateOnNewDocument((s) => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({
        essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString(),
      }));
      localStorage.setItem('niknote_optional_analytics', 'declined');
      if (s) localStorage.setItem('niknote.theme', s);
    } catch { /* storage blocked */ }
  }, scheme);
  await page.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 90000 });
  // The workspace hydrates its guest session; give it room before shooting.
  await new Promise((r) => setTimeout(r, 5000));

  // The first-visit premium offer fires on /home after ~5s (it is only
  // suppressed on the marketing root). A returning visitor never sees it, so
  // dismiss it the way a real visitor would before capturing the workspace.
  const dismissed = await page.evaluate(() => {
    const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
      .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
    const target = pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i) || pick(/^\s*×\s*$/);
    if (!target) return false;
    target.click();
    return true;
  });
  if (dismissed) await new Promise((r) => setTimeout(r, 1200));
  return page;
}

const report = {};

// ---- desktop, light -------------------------------------------------------
const desk = await open(1440, 900, false, null);
await desk.screenshot({ path: `${OUT}/home-desktop-1440.png` });
await desk.screenshot({ path: `${OUT}/home-desktop-1440-full.png`, fullPage: true });
report.desktop = await desk.evaluate(() => ({
  url: location.pathname,
  shell: Boolean(document.querySelector('.nik-desktop')),
  h1: document.querySelector('h1')?.innerText?.trim().slice(0, 80) || null,
  greeting: document.body.innerText.match(/Good (Morning|Afternoon|Evening|Night)[^\n]*/i)?.[0] || null,
  sidebar: document.body.innerText.includes('My Notes'),
  focusTimer: document.body.innerText.includes('Focus Timer'),
  scrollW: document.documentElement.scrollWidth,
  docW: document.documentElement.clientWidth,
}));
await desk.close();

// ---- desktop, dark (the app's own theme class) ---------------------------
const dark = await open(1440, 900, false, null);
await dark.evaluate(() => document.documentElement.classList.add('dark'));
await new Promise((r) => setTimeout(r, 1200));
await dark.screenshot({ path: `${OUT}/home-desktop-dark.png` });
await dark.close();

// ---- phone ---------------------------------------------------------------
const phone = await open(390, 844, true, null);
await phone.screenshot({ path: `${OUT}/home-mobile-390.png` });
await phone.screenshot({ path: `${OUT}/home-mobile-390-full.png`, fullPage: true });
report.mobile = await phone.evaluate(() => ({
  url: location.pathname,
  shell: document.querySelector('.nn-mobile') ? 'nn-mobile' : (document.querySelector('.nik-mobile') ? 'nik-mobile' : 'unknown'),
  firstHeading: document.querySelector('h1')?.innerText?.trim().slice(0, 60) || null,
  scrollW: document.documentElement.scrollWidth,
  docW: document.documentElement.clientWidth,
}));
await phone.close();

await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log('files:', fs.readdirSync(OUT).join(', '));
