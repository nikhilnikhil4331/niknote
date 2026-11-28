import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote.site.theme','dark'); localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()})); } catch {} });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
await page.evaluate(() => document.getElementById('product')?.scrollIntoView());
await new Promise(r => setTimeout(r, 1200));
const info = await page.evaluate(() => {
  const markers = [...document.querySelectorAll('.nks-marker')];
  return markers.map(m => {
    const cs = getComputedStyle(m);
    const inner = m.querySelector('span') || m;
    const ics = getComputedStyle(inner);
    return { text: m.textContent, rect: m.getBoundingClientRect().toJSON(), bg: cs.backgroundColor, color: cs.color, innerColor: ics.color, transform: cs.transform, varInk: cs.getPropertyValue('--nks-marker-ink'), overflow: cs.overflow, display: ics.display, fontSize: ics.fontSize };
  });
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
