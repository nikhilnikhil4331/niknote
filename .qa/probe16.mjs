import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
const stacks = [];
p.on('console', async (m) => {
  if (m.type() !== 'error') return;
  const args = await Promise.all(m.args().map(async a => { try { return await a.evaluate(v => v && v.stack ? v.stack.split('\n').slice(0,4).join(' <- ') : String(v).slice(0,120)); } catch { return '?'; } }));
  stacks.push({text: m.text().slice(0,110), args});
});
p.on('pageerror', e => stacks.push({pageerror: String(e).slice(0,200), stack: (e.stack||'').split('\n').slice(0,5).join(' <- ')}));
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,4000));
console.log(JSON.stringify(stacks, null, 1));
await b.close();
