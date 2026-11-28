import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const out = '.qa/w320'; fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 320, height: 720, isMobile: true, hasTouch: true } });
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()})); } catch {} });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1500));
const r = await page.evaluate(() => {
  const el = document.getElementById('playground');
  el?.scrollIntoView();
  const bar = document.querySelector('.nks-playground-bar');
  const sheet = document.querySelector('.nks-paper-sheet');
  const styles = document.querySelector('.nks-style-grid');
  return {
    scrollW: document.documentElement.scrollWidth, docW: document.documentElement.clientWidth,
    bar: bar ? { h: Math.round(bar.getBoundingClientRect().height), w: Math.round(bar.getBoundingClientRect().width), over: bar.scrollWidth > bar.clientWidth + 1 } : null,
    sheet: sheet ? { w: Math.round(sheet.getBoundingClientRect().width), h: Math.round(sheet.getBoundingClientRect().height) } : null,
    styleCols: styles ? getComputedStyle(styles).gridTemplateColumns : null,
  };
});
console.log(JSON.stringify(r));
await new Promise(r => setTimeout(r, 700));
await page.screenshot({ path: `${out}/playground.png` });
await page.evaluate(() => window.scrollTo(0, 0));
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: `${out}/hero.png` });
await browser.close();
