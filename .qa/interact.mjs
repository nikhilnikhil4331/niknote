import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 1200));
await page.evaluate(() => { const b=[...document.querySelectorAll('button')].find(x=>/essential only/i.test(x.textContent||'')); if(b) b.click(); });
const out = {};

// 1. theme control
await page.evaluate(() => document.querySelector('.nks-hero ~ * .nks-theme, header .nks-theme').querySelectorAll('.nks-theme-btn')[2].click());
await new Promise(r => setTimeout(r, 400));
out.themeAfterDark = await page.evaluate(() => ({ attr: document.querySelector('.nks-site').getAttribute('data-nks-theme'), stored: localStorage.getItem('niknote.site.theme'), html: document.documentElement.className, checked: [...document.querySelector('header .nks-theme').querySelectorAll('.nks-theme-btn')].map(b => b.getAttribute('aria-checked')), groups: document.querySelectorAll('.nks-theme').length }));
await page.evaluate(() => document.querySelector('header .nks-theme').querySelectorAll('.nks-theme-btn')[1].click());
await new Promise(r => setTimeout(r, 300));
out.themeAfterSystem = await page.evaluate(() => ({ attr: document.querySelector('.nks-site').getAttribute('data-nks-theme'), stored: localStorage.getItem('niknote.site.theme') }));

// 2. playground interactions
await page.evaluate(() => document.querySelector('#playground').scrollIntoView());
await new Promise(r => setTimeout(r, 300));
const before = await page.evaluate(() => ({ font: getComputedStyle(document.querySelector('.nks-paper-body')).fontFamily, paper: document.querySelector('.nks-paper-sheet').className, ink: getComputedStyle(document.querySelector('.nks-paper-body')).color }));
await page.evaluate(() => {
  const opts = [...document.querySelectorAll('.nks-style-option')];
  opts[3]?.click();
  const chips = [...document.querySelectorAll('#playground .nks-chip')];
  chips.find(c => /Graph/i.test(c.textContent))?.click();
  document.querySelectorAll('#playground .nks-swatch')[2]?.click();
});
await new Promise(r => setTimeout(r, 250));
const after = await page.evaluate(() => ({ font: getComputedStyle(document.querySelector('.nks-paper-body')).fontFamily, paper: document.querySelector('.nks-paper-sheet').className, ink: getComputedStyle(document.querySelector('.nks-paper-body')).color }));
out.playground = { before, after, changed: before.font !== after.font && before.paper !== after.paper && before.ink !== after.ink };

// 3. typing into the sheet
await page.evaluate(() => { const el = document.querySelector('.nks-paper-body'); el.focus(); });
await page.type('.nks-paper-body', ' extra words', { delay: 12 });
await new Promise(r => setTimeout(r, 300));
out.typing = await page.evaluate(() => ({ text: document.querySelector('.nks-paper-body').innerText.slice(-40), counter: document.querySelector('.nks-bar-note').textContent }));

// 4. FAQ keyboard + aria
await page.evaluate(() => document.querySelector('#faq').scrollIntoView());
await page.evaluate(() => document.querySelector('#nks-faq-trigger-export').click());
await new Promise(r => setTimeout(r, 200));
out.faq = await page.evaluate(() => ({
  expanded: document.querySelector('#nks-faq-trigger-export').getAttribute('aria-expanded'),
  panelHidden: document.querySelector('#nks-faq-panel-export').hasAttribute('hidden'),
  firstCollapsed: document.querySelector('#nks-faq-trigger-styles').getAttribute('aria-expanded'),
}));

// 5. cursor: enabled on desktop, state changes over a button
await page.mouse.move(700, 60);
await new Promise(r => setTimeout(r, 400));
out.cursorDefault = await page.evaluate(() => ({ attr: document.querySelector('.nks-site').getAttribute('data-nks-cursor'), state: document.querySelector('.nks-site').getAttribute('data-nks-cursor-state'), glyph: !!document.querySelector('.nks-cursor') }));
const rect = await page.evaluate(() => { const b = document.querySelector('.nks-nav-actions .nks-btn'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await page.mouse.move(rect.x, rect.y);
await new Promise(r => setTimeout(r, 300));
out.cursorHover = await page.evaluate(() => document.querySelector('.nks-site').getAttribute('data-nks-cursor-state'));
await page.screenshot({ path: '/home/user/niknote/.qa/cursor-hover.png', clip: { x: rect.x - 90, y: rect.y - 40, width: 300, height: 110 } });

// 6. "open in editor" handoff (no owner yet → navigates, no crash)
await page.evaluate(() => document.querySelector('#playground .nks-playground-bar .nks-btn--primary').click());
await new Promise(r => setTimeout(r, 2500));
out.handoff = await page.evaluate(() => ({ url: location.pathname, pending: sessionStorage.getItem('niknote-mobile-open'), title: document.title }));
console.log(JSON.stringify({ out, errs }, null, 1));
await browser.close();
