import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()})); } catch {} });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1200));
// type distinctive text in the playground first
await page.evaluate(() => document.getElementById('playground')?.scrollIntoView());
await new Promise(r => setTimeout(r, 700));
await page.evaluate(() => {
  const box = document.querySelector('.nks-paper-body');
  if (box) { box.focus(); box.innerText = 'Zeta revision cue — chapter nine.'; box.dispatchEvent(new Event('input', { bubbles: true })); }
});
await new Promise(r => setTimeout(r, 500));
const before = await page.evaluate(() => ({ disabled: [...document.querySelectorAll('#playground button')].find(b => /Open this note/i.test(b.textContent||''))?.getAttribute('aria-disabled'), payload: sessionStorage.getItem('niknote-mobile-open') }));
console.log('before', JSON.stringify(before));
await page.evaluate(() => { const b = [...document.querySelectorAll('#playground button')].find(x => /Open this note in the editor/i.test(x.textContent || '')); b?.click(); });
await new Promise(r => setTimeout(r, 4000));
const after = await page.evaluate(() => {
  const eds = [...document.querySelectorAll('[contenteditable="true"]')];
  return { url: location.pathname, text: eds.map(e => e.innerText).join(' | ').slice(0, 300), count: eds.length };
});
console.log('after', JSON.stringify(after));
console.log('errs', JSON.stringify(errs.slice(0, 3)));
await page.screenshot({ path: '.qa/handoff.png' });
await browser.close();
