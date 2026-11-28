import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
fs.mkdirSync('.qa/before', { recursive: true });
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
const shots = [
  { name: 'desktop', w: 1440, h: 900 },
  { name: 'mobile', w: 390, h: 844, mobile: true },
];
for (const s of shots) {
  const page = await browser.newPage();
  await page.setViewport({ width: s.w, height: s.h, isMobile: !!s.mobile, hasTouch: !!s.mobile, deviceScaleFactor: s.mobile ? 2 : 1 });
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() })); } catch {} });
  await page.goto('http://localhost:5199/', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r => setTimeout(r, 2500));
  // dismiss anything modal so the page itself is visible
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('button')) {
      if (/essential only|accept all|not now|close/i.test((b.textContent || '') + (b.getAttribute('aria-label') || ''))) { b.click(); }
    }
  });
  await new Promise(r => setTimeout(r, 1200));
  await page.screenshot({ path: `.qa/before/${s.name}-hero.png` });
  await page.screenshot({ path: `.qa/before/${s.name}-full.png`, fullPage: true });
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth, docW: document.documentElement.clientWidth,
    h1: document.querySelector('h1')?.innerText, height: document.body.scrollHeight,
    sections: document.querySelectorAll('section').length,
  }));
  console.log(s.name, JSON.stringify(metrics));
  await page.close();
}
await browser.close();
