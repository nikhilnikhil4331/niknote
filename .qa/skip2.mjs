import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 900));
await page.evaluate(() => {
  const el = document.querySelector('.nks-skip');
  window.__log = [];
  el.addEventListener('transitionrun', () => window.__log.push('run ' + Math.round(el.getBoundingClientRect().top)));
  el.addEventListener('transitionstart', () => window.__log.push('start'));
  el.addEventListener('transitionend', () => window.__log.push('end ' + Math.round(el.getBoundingClientRect().top)));
});
await page.keyboard.press('Tab');
await new Promise(r => setTimeout(r, 500));
console.log(await page.evaluate(() => {
  const el = document.querySelector('.nks-skip');
  const cs = getComputedStyle(el);
  return JSON.stringify({ top: cs.top, rect: Math.round(el.getBoundingClientRect().top), log: window.__log, focused: document.activeElement === el, duration: cs.transitionDuration, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches });
}));
await browser.close();
