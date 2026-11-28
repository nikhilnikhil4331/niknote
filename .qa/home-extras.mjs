// Extra views for /home: the app's real dark mode (driven by the same
// `theme` key the app itself reads) and the parts of the workspace that sit
// below the fold. The scroll-reveal used by the dashboard only paints what is
// actually in view, so each band is captured in place rather than as one
// stitched full-page shot.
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

async function open({ w, h, mobile, theme }, out) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((t) => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({
        essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString(),
      }));
      localStorage.setItem('niknote_optional_analytics', 'declined');
      // The app's single appearance source (see useMobileAppearance).
      if (t) localStorage.setItem('theme', t);
      // Dismiss the one-time premium offer the way a returning visitor has.
      localStorage.setItem('niknote:pricing-popup:last-shown', String(Date.now()));
      sessionStorage.setItem('niknote:pricing-popup:dismissed', '1');
    } catch { /* storage blocked */ }
  }, theme || '');
  await page.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 5200));
  await page.evaluate(() => {
    const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
      .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
    (pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i))?.click();
  });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: `${OUT}/${out}-top.png` });
  return page;
}

/** Scroll the dashboard's inner container and shoot each band. */
async function bands(page, prefix, scroller) {
  const offsets = await page.evaluate((sel) => {
    const box = sel ? document.querySelector(sel) : null;
    const target = box || document.scrollingElement;
    const max = target.scrollHeight - target.clientHeight;
    return { max, step: Math.round(target.clientHeight * 0.9) };
  }, scroller);
  let shot = 0;
  for (let y = offsets.step; y <= offsets.max + offsets.step; y += offsets.step) {
    await page.evaluate(({ sel, y }) => {
      const box = sel ? document.querySelector(sel) : null;
      const target = box || document.scrollingElement;
      target.scrollTo({ top: y, behavior: 'instant' });
    }, { sel: scroller, y });
    await new Promise((r) => setTimeout(r, 1100));
    shot += 1;
    await page.screenshot({ path: `${OUT}/${prefix}-scroll${shot}.png` });
    if (shot >= 4) break;
  }
  return { max: offsets.max, shots: shot };
}

const result = {};

// Desktop dark — same workspace, Midnight theme.
const dark = await open({ w: 1440, h: 900, mobile: false, theme: 'dark' }, 'home-desktop-dark');
result.darkApplied = await dark.evaluate(() => ({
  htmlClass: document.documentElement.className,
  bodyBg: getComputedStyle(document.body).backgroundColor,
  stored: localStorage.getItem('theme'),
}));
result.darkBands = await bands(dark, 'home-desktop-dark', '[data-desktop-scroll], .nn-desktop-main, main');
await dark.close();

// Desktop light — the bands below the fold.
const light = await open({ w: 1440, h: 900, mobile: false, theme: 'light' }, 'home-desktop-light');
result.lightBands = await bands(light, 'home-desktop-light', '[data-desktop-scroll], .nn-desktop-main, main');
await light.close();

// Phone — scrolled views.
const phone = await open({ w: 390, h: 844, mobile: true, theme: 'light' }, 'home-mobile-light');
result.mobileBands = await bands(phone, 'home-mobile-light', null);
await phone.close();

await browser.close();
fs.writeFileSync(`${OUT}/extras.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
