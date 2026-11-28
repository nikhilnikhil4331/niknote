import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()})); } catch {} });
await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' });
const samples = [];
for (const t of [300, 800, 1500, 2500, 4000, 6000]) {
  await new Promise(r => setTimeout(r, t === 300 ? 300 : 0));
  if (t > 300) await new Promise(r => setTimeout(r, 0));
  const s = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('#playground button')].find(b => /Open this note in the editor/i.test(b.textContent || ''));
    return { disabled: btn?.getAttribute('aria-disabled'), text: btn?.textContent?.trim().slice(0, 40) };
  });
  samples.push({ t, ...s });
  await new Promise(r => setTimeout(r, 700));
}
console.log(JSON.stringify(samples));
// now click it as a fresh guest
await page.evaluate(() => { window.scrollTo(0, 0); document.getElementById('playground')?.scrollIntoView(); });
await new Promise(r => setTimeout(r, 600));
await page.evaluate(() => { const b = [...document.querySelectorAll('#playground button')].find(x => /Open this note in the editor/i.test(x.textContent || '')); b?.click(); });
await new Promise(r => setTimeout(r, 2500));
const after = await page.evaluate(() => ({ url: location.pathname, title: document.querySelector('h1, [contenteditable="true"]')?.textContent?.slice(0, 60), blocks: document.querySelectorAll('[contenteditable="true"]').length, body: document.body.innerText.slice(0, 120).replace(/\s+/g,' ') }));
console.log(JSON.stringify(after));
await browser.close();
