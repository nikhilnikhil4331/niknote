import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
for (const route of ['/', '/home', '/notebooks']) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const scripts = [];
  p.on('response', async (res) => {
    if (res.request().resourceType() !== 'script') return;
    let n = +(res.headers()['content-length'] || 0);
    if (!n) { const buf = await res.buffer().catch(()=>null); n = buf ? buf.length : 0; }
    scripts.push({ name: res.url().split('/').pop(), kb: Math.round(n/1024), t: Date.now() - t0 });
  });
  await p.evaluateOnNewDocument(() => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote.pricing-popup:last-shown', String(Date.now()));
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  const t0 = Date.now();
  await p.goto('http://localhost:4173'+route, { waitUntil:'load', timeout:60000 });
  await new Promise(r=>setTimeout(r,3500));
  const fcp = await p.evaluate(()=> (performance.getEntriesByType('paint').find(e=>e.name==='first-contentful-paint')||{}).startTime);
  const before = scripts.filter(s=>s.t <= fcp).reduce((a,c)=>a+c.kb,0);
  const after = scripts.filter(s=>s.t > fcp).reduce((a,c)=>a+c.kb,0);
  const lazy = scripts.filter(s=>s.t > fcp);
  console.log(`${route.padEnd(11)} FCP=${Math.round(fcp)}ms  before-FCP=${before}KB  after=${after}KB  total=${before+after}KB`);
  console.log(`   deferred: ${lazy.map(s=>`${s.name}(${s.kb}KB)`).join(' ') || 'none'}`);
  await p.close();
}
await b.close();
