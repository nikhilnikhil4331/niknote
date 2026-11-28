// Final delivery captures, taken from the production build (vite preview) at
// 2x, in both themes and at desktop / phone / wide widths.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = '.qa/final';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.SHOT_BASE || 'http://localhost:4173/';
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const SECTIONS = [
  ['01-hero', null],
  ['02-playground', 'playground'],
  ['03-features', 'features'],
  ['04-editorial', 'nks-editorial-heading'],
  ['05-how', 'nks-how-heading'],
  ['06-product', 'nks-tour-heading'],
  ['07-pricing', 'pricing'],
  ['08-faq', 'faq'],
  ['09-final', 'nks-final-heading'],
  ['10-footer', 'nks-footer'],
];

async function open(theme, w, h, mobile) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument((t) => {
    try {
      localStorage.setItem('niknote.site.theme', t);
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
    } catch { /* storage blocked */ }
  }, theme);
  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1600));
  // Reveal everything so a capture never catches a fade mid-flight.
  await page.evaluate(async () => {
    document.querySelectorAll('.nks-reveal').forEach((n) => {
      n.classList.add('nks-reveal--in');
      n.setAttribute('data-hidden', 'false');
    });
    document.querySelectorAll('[data-reveal="pending"]').forEach((n) => n.setAttribute('data-reveal', 'in'));
    window.scrollTo(0, document.body.scrollHeight);
  });
  await new Promise((r) => setTimeout(r, 1500));
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((r) => setTimeout(r, 1000));
  return page;
}

const goTo = async (page, id, offset) => {
  const ok = await page.evaluate((target) => {
    const el = document.getElementById(target);
    if (!el) return false;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: 'instant' });
    return true;
  }, id);
  if (!ok) console.log('missing section', id);
  await new Promise((r) => setTimeout(r, 900));
  return ok;
};

for (const theme of ['light', 'dark']) {
  const page = await open(theme, 1440, 900, false);
  await page.screenshot({ path: `${OUT}/desktop-${theme}-00-full.png`, fullPage: true });
  for (const [name, id] of SECTIONS) {
    if (id) await goTo(page, id, 76);
    await page.screenshot({ path: `${OUT}/desktop-${theme}-${name}.png` });
  }
  await page.close();

  const phone = await open(theme, 390, 844, true);
  await phone.screenshot({ path: `${OUT}/mobile-${theme}-00-full.png`, fullPage: true });
  for (const [name, id] of [['01-hero', null], ['02-playground', 'playground'], ['03-features', 'features'], ['07-pricing', 'pricing'], ['08-faq', 'faq'], ['09-final', 'nks-final-heading']]) {
    if (id) await goTo(phone, id, 64);
    await phone.screenshot({ path: `${OUT}/mobile-${theme}-${name}.png` });
  }
  await phone.evaluate(() => window.scrollTo(0, 0));
  await new Promise((r) => setTimeout(r, 600));
  await phone.evaluate(() => {
    const toggle = document.querySelector('[data-nks-nav-toggle]') || document.querySelector('.nks-nav-toggle');
    toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 800));
  await phone.screenshot({ path: `${OUT}/mobile-${theme}-11-nav-open.png` });
  await phone.close();
}

const wide = await open('light', 1920, 1080, false);
await wide.screenshot({ path: `${OUT}/wide-1920-hero.png` });
await goTo(wide, 'features', 76);
await wide.screenshot({ path: `${OUT}/wide-1920-features.png` });
await wide.close();

await browser.close();
console.log('captured', fs.readdirSync(OUT).length, 'files');
