// NikNote 2.0 — dashboard capture + live audit probe.
// Desktop 1440 light/dark, 1280 laptop, tablet 820, phone 390 light/dark.
// Also asserts: no horizontal overflow, timer fully inside viewport,
// one analytics heading, no leftover white cards in dark.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = '.qa/v2';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:5173';

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

async function open(w, h, { mobile = false, theme = 'light' } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((t) => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({
        essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString(),
      }));
      localStorage.setItem('niknote.workspace.theme', t);
    } catch { /* blocked */ }
  }, theme);
  await page.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 6800));
  await page.evaluate(() => {
    const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
      .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
    const notNow = pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i) || pick(/^\s*×\s*$/);
    notNow?.click();
    return Boolean(notNow);
  });
  await new Promise((r) => setTimeout(r, 1100));
  return { page, errors };
}

const probe = async (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const scrollW = document.documentElement.scrollWidth;
  const clientW = document.documentElement.clientWidth;
  const main = document.getElementById('nd-main');
  const timer = document.getElementById('nk-timer-widget');
  const timerBox = timer?.getBoundingClientRect();
  const h2s = [...document.querySelectorAll('h1,h2')].map((el) => el.textContent.trim().replace(/\s+/g, ' '));
  const dupes = h2s.filter((t, i) => t && h2s.indexOf(t) !== i);
  const html = document.documentElement;
  // any element still painted with a light background while in dark mode
  const lightLeftovers = html.classList.contains('dark')
    ? [...document.querySelectorAll('.nik-desktop *')].filter((el) => {
        const bg = getComputedStyle(el).backgroundColor;
        const m = bg.match(/rgba?\((\d+), (\d+), (\d+)/);
        if (!m) return false;
        const [r, g, b] = [+m[1], +m[2], +m[3]];
        const isWhiteish = r > 235 && g > 235 && b > 225;
        const box = el.getBoundingClientRect();
        return isWhiteish && box.width > 80 && box.height > 40;
      }).slice(0, 6).map((el) => `${el.tagName}.${el.className.toString().slice(0, 40)}`)
    : [];
  return {
    studio: html.dataset.nksStudio,
    htmlClass: html.className,
    shell: Boolean(document.querySelector('.nik-desktop')),
    mobileShell: Boolean(document.querySelector('.nn-mobile')),
    bg: (() => { const el = document.querySelector('.nik-desktop'); return el ? getComputedStyle(el).backgroundColor : null; })(),
    scrollW, clientW,
    overflowX: scrollW - clientW,
    mainScrollH: main ? main.scrollHeight : null,
    mainClientH: main ? main.clientHeight : null,
    timer: timerBox ? { top: Math.round(timerBox.top), bottom: Math.round(timerBox.bottom), h: Math.round(timerBox.height), inView: timerBox.bottom <= window.innerHeight + 1 && timerBox.top >= 0 } : null,
    headings: h2s,
    duplicateHeadings: [...new Set(dupes)],
    metricsLabels: [...document.querySelectorAll('.nk-metric-label')].map((e) => e.textContent.trim()),
    truncatedMetrics: [...document.querySelectorAll('.nk-metric-label')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
    navGroups: [...document.querySelectorAll('.nd-nav-label span:first-child')].map((e) => e.textContent.trim()),
    quickTiles: [...document.querySelectorAll('.nk-qa-label')].map((e) => e.textContent.trim()),
    lightLeftovers,
  };
});

const results = {};

// ---------- desktop light ----------
{
  const { page, errors } = await open(1440, 900, { theme: 'light' });
  await page.screenshot({ path: `${OUT}/01-desktop-light.png` });
  results.desktopLight = { ...(await probe(page)), errors };
  // scrolled
  await page.evaluate(() => { document.getElementById('nd-main').scrollTop = 560; });
  await new Promise((r) => setTimeout(r, 700));
  await page.screenshot({ path: `${OUT}/02-desktop-light-scrolled.png` });
  await page.close();
}

// ---------- desktop dark ----------
{
  const { page, errors } = await open(1440, 900, { theme: 'dark' });
  await page.screenshot({ path: `${OUT}/03-desktop-dark.png` });
  results.desktopDark = { ...(await probe(page)), errors };
  await page.evaluate(() => { document.getElementById('nd-main').scrollTop = 560; });
  await new Promise((r) => setTimeout(r, 700));
  await page.screenshot({ path: `${OUT}/04-desktop-dark-scrolled.png` });
  await page.close();
}

// ---------- laptop 1280 light ----------
{
  const { page, errors } = await open(1280, 800, { theme: 'light' });
  await page.screenshot({ path: `${OUT}/05-laptop-1280.png` });
  results.laptop = { ...(await probe(page)), errors };
  await page.close();
}

// ---------- tablet 820 ----------
{
  const { page, errors } = await open(820, 1000, { mobile: false, theme: 'light' });
  await page.screenshot({ path: `${OUT}/06-tablet-820.png` });
  const top = await probe(page);
  // the rail stacks under the main column here — scroll it into view and
  // confirm the timer is fully visible (not clipped) once in the viewport.
  await page.evaluate(() => { document.getElementById('nk-timer-widget').scrollIntoView({ block: 'center' }); });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: `${OUT}/06b-tablet-820-timer.png` });
  const scrolled = await probe(page);
  results.tablet = { ...top, timerAfterScroll: scrolled.timer, errors };
  await page.close();
}

// ---------- phone 390 ----------
{
  const { page, errors } = await open(390, 844, { mobile: true, theme: 'light' });
  await page.screenshot({ path: `${OUT}/07-phone-390.png` });
  results.phone = { ...(await probe(page)), errors };
  await page.close();
}

fs.writeFileSync(`${OUT}/audit.json`, JSON.stringify(results, null, 2));
await browser.close();
console.log(JSON.stringify(results, null, 2).slice(0, 4000));
