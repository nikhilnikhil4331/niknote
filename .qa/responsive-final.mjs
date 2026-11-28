import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
const rows = [];
for (const w of [320, 375, 390, 768, 1024, 1440, 1920]) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 900, isMobile: w <= 390, hasTouch: w <= 390 });
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() })); } catch {} });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 1200));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise(r => setTimeout(r, 600));
  await new Promise(r => setTimeout(r, 900));
  const m = await page.evaluate(() => {
    const docW = document.documentElement.clientWidth;
    const bad = [];
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > docW + 1.5 || r.left < -1.5) bad.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').filter(Boolean).slice(0, 2).join('.')} [${Math.round(r.left)}..${Math.round(r.right)}]`);
    });
    const small = [];
    document.querySelectorAll('a, button, [role="button"], input, [role="radio"]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      if (r.height < 24 || r.width < 24) small.push(`${el.tagName.toLowerCase()} ${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    });
    return { scrollW: document.documentElement.scrollWidth, docW, bad: bad.slice(0, 6), small: Array.from(new Set(small)).slice(0, 6) };
  });
  rows.push({ width: w, ...m });
  await page.close();
}
console.log(JSON.stringify(rows, null, 1));
fs.writeFileSync('.qa/responsive-final.json', JSON.stringify(rows, null, 2));
