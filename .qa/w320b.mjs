import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const out = '.qa/w320'; fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 320, height: 720, isMobile: true, hasTouch: true } });
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()})); } catch {} });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1200));
await page.evaluate(() => {
  const bar = document.querySelector('.nks-paper-stage');
  bar?.scrollIntoView({ block: 'start' });
});
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: `${out}/sheet.png` });
await page.evaluate(() => document.querySelector('.nks-playground-bar')?.scrollIntoView({ block: 'center' }));
await new Promise(r => setTimeout(r, 600));
await page.screenshot({ path: `${out}/bar.png` });
await browser.close();
