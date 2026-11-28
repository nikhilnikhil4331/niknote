import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.evaluateOnNewDocument(() => {
  const orig = localStorage.setItem.bind(localStorage);
  window.__writes = [];
  localStorage.setItem = (k, v) => {
    if (/linkedTask|timerSettings|timerMode/.test(k)) {
      window.__writes.push({ key: k, stack: new Error().stack.split('\n').slice(2, 9).join('\n') });
    }
    return orig(k, v);
  };
});
p.on('console', async (m) => {
  if (!/Cannot update a component/.test(m.text())) return;
  const args = await Promise.all(m.args().map(a => a.evaluate(v => String(v))));
  console.log('WARN:', args.slice(1,4).join(' | '));
});
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,3500));
const writes = await p.evaluate(()=>window.__writes.slice(0,4));
console.log('WRITES:', JSON.stringify(writes, null, 1).slice(0, 2500));
await b.close();
