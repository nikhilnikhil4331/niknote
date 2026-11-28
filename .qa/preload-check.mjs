import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
// Block ALL script responses; whatever requests fire are "eager" by definition.
await p.setRequestInterception(true);
const hits = [];
p.on('request', (r) => {
  if (r.resourceType() === 'script') { hits.push(r.url().split('/').pop()); r.abort(); }
  else r.continue();
});
await p.goto('http://localhost:4173/home', { waitUntil:'domcontentloaded', timeout:30000 }).catch(()=>{});
await new Promise(r=>setTimeout(r,2500));
const chartish = hits.filter(h=>/BarChart|PieChart|recharts|AnalyticsPanel/i.test(h));
console.log('scripts requested before any script executed:', hits.length);
console.log('chart scripts:', chartish.length ? chartish.join(' ') : 'NONE — not on the eager path');
await b.close();
