// Keyboard-only walk: tab through the page, record the focus order and check
// that every stop is visible and nothing traps the caret.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1200));
const order = [];
for (let i = 0; i < 42; i += 1) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName, label: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 42),
      top: Math.round(r.top),
      w: Math.round(r.width), h: Math.round(r.height),
      visible: r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none',
      hasRing: cs.outlineStyle !== 'none' || cs.boxShadow !== 'none',
      inView: r.top < 900 && r.bottom > 0,
      focused: document.activeElement === el,
    };
  });
  if (!info) break;
  order.push(info);
  if (!info.visible) console.log('INVISIBLE STOP:', JSON.stringify(info));
}
console.log(JSON.stringify(order.map((o, i) => `${i + 1}. ${o.tag} "${o.label}" ${o.w}x${o.h} top=${o.top}${o.hasRing ? ' ring' : ' NORING'}${o.inView ? '' : ' offscreen'}`), null, 1));
// Escape closes the mobile panel / no focus trap
await page.keyboard.press('Escape');
console.log('after Escape active:', await page.evaluate(() => document.activeElement?.tagName));
await browser.close();
