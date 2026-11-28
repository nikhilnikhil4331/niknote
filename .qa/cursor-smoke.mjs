// The cursor depends on (pointer: fine) + (hover: hover), which headless
// Chromium reports as false. To verify the *app wiring* rather than the
// browser's capability report, we stub those two MediaQueryLists before the
// bundle loads and drive real pointer events through CDP.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message.slice(0, 200)));
await page.evaluateOnNewDocument(() => {
  const real = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    if (/pointer: fine|hover: hover/.test(query)) {
      return { matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent() { return false; } };
    }
    return real(query);
  };
});
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 900));
await page.mouse.move(700, 400);
await new Promise(r => setTimeout(r, 250));
const rest = await page.evaluate(() => ({
  attr: document.querySelector('.nks-site').getAttribute('data-nks-cursor'),
  state: document.querySelector('.nks-site').getAttribute('data-nks-cursor-state'),
  glyph: !!document.querySelector('.nks-cursor'),
  transform: document.querySelector('.nks-cursor')?.style.transform,
  bodyCursor: getComputedStyle(document.body).cursor,
}));
const btn = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Start writing — free/.test(x.textContent)); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await page.mouse.move(btn.x, btn.y, { steps: 5 });
await new Promise(r => setTimeout(r, 350));
const hover = await page.evaluate(() => ({
  state: document.querySelector('.nks-site').getAttribute('data-nks-cursor-state'),
  transform: document.querySelector('.nks-cursor')?.style.transform,
  ringOpacity: getComputedStyle(document.querySelector('.nks-cursor-ring')).opacity,
  btnCursor: getComputedStyle([...document.querySelectorAll('button')].find(x => /Start writing — free/.test(x.textContent))).cursor,
}));
await page.screenshot({ path: '/home/user/niknote/.qa/cursor-hover.png', clip: { x: btn.x - 130, y: btn.y - 55, width: 380, height: 120 } });
await page.evaluate(() => document.querySelector('#playground').scrollIntoView());
await new Promise(r => setTimeout(r, 400));
const target = await page.evaluate(() => { const r = document.querySelector('.nks-paper-body').getBoundingClientRect(); return { x: r.x + 140, y: r.y + 36 }; });
await page.mouse.move(target.x, target.y);
await new Promise(r => setTimeout(r, 300));
const textState = await page.evaluate(() => ({
  state: document.querySelector('.nks-site').getAttribute('data-nks-cursor-state'),
  opacity: document.querySelector('.nks-cursor')?.style.opacity,
  sheetCursor: getComputedStyle(document.querySelector('.nks-paper-body')).cursor,
}));
console.log(JSON.stringify({ rest, hover, textState, errs }, null, 1));
await browser.close();
