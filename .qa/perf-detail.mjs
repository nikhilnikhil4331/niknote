import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
const scripts = [];
p.on('response', async (res) => {
  if (res.request().resourceType() !== 'script') return;
  let n = +(res.headers()['content-length'] || 0);
  if (!n) { const buf = await res.buffer().catch(()=>null); n = buf ? buf.length : 0; }
  scripts.push([res.url().split('/').pop(), n]);
});
await p.evaluateOnNewDocument(() => localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true})));
await p.goto('http://localhost:4173/', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,2500));
scripts.sort((a,b)=>b[1]-a[1]);
console.log('TOP SCRIPTS on / :');
scripts.slice(0,12).forEach(([n,s])=>console.log(`  ${(s/1024).toFixed(0).padStart(5)}KB  ${n}`));
console.log(`  total ${(scripts.reduce((a,c)=>a+c[1],0)/1024).toFixed(0)}KB across ${scripts.length} scripts`);
await b.close();
