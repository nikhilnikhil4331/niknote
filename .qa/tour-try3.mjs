import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 880 } });
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() })); } catch {} });
await page.goto('http://localhost:5173/editor/new', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 3200));
// click into the editor canvas, then type with the keyboard
const canvas = await page.$('[contenteditable="true"]');
if (canvas) { await canvas.click(); }
await page.keyboard.type('Photosynthesis revision', { delay: 18 });
await page.keyboard.press('Enter');
await page.keyboard.type('6CO2 + 6H2O + light -> C6H12O6 + 6O2', { delay: 8 });
await new Promise(r => setTimeout(r, 1200));
const words = await page.evaluate(() => (document.body.innerText.match(/(\d+) words/) || [])[1]);
console.log('words', words);
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Export handwritten PDF/i.test(x.textContent || '')); b?.click(); });
await new Promise(r => setTimeout(r, 2500));
const after = await page.evaluate(() => (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 500));
console.log('AFTER:', after);
await page.screenshot({ path: '.qa/editor-export.png' });
await browser.close();
