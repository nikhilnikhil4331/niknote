import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 900));
const isBody = await page.evaluate(() => document.activeElement === document.body);
await page.keyboard.press('Tab');
const first = await page.evaluate(() => {
  const el = document.activeElement;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return { text: el.textContent?.trim(), top: Math.round(r.top), h: Math.round(r.height), position: cs.position, outline: cs.outlineStyle, active: document.activeElement === el, isBodyBefore: null };
});
console.log(JSON.stringify({ isBody, first }));
await page.screenshot({ path: '.qa/skip-focus.png', clip: { x: 0, y: 0, width: 420, height: 120 } });
// Where is the element after focusing? Ask the browser.
const linked = await page.evaluate(() => {
  document.querySelector('.nks-skip')?.focus();
  const r = document.querySelector('.nks-skip').getBoundingClientRect();
  return { top: Math.round(r.top), h: Math.round(r.height) };
});
console.log('focused via .focus():', JSON.stringify(linked));
await browser.close();
