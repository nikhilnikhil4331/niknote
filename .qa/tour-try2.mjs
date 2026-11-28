import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 880 } });
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() })); } catch {} });
await page.goto('http://localhost:5173/editor/new', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 3000));
// type real text into the first editable block
await page.evaluate(() => {
  const ed = document.querySelector('[contenteditable="true"]');
  if (ed) { ed.focus(); document.execCommand('insertText', false, 'Photosynthesis — revision\n6CO2 + 6H2O + light → C6H12O6 + 6O2\nchloroplast · chlorophyll · glucose\nRemember: light in, sugar out.'); }
});
await new Promise(r => setTimeout(r, 900));
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Export handwritten PDF/i.test(x.textContent || '')); b?.click(); });
await new Promise(r => setTimeout(r, 1500));
const state = await page.evaluate(() => ({ body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 700) }));
console.log(state.body);
await page.screenshot({ path: '.qa/editor-export.png' });
await browser.close();
