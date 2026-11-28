import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
for (const route of ['/', '/home', '/notebooks', '/settings']) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const bytes = { js: 0, css: 0, font: 0, img: 0, other: 0 };
  let reqs = 0;
  p.on('response', async (res) => {
    reqs++;
    try {
      const h = res.headers()['content-length'];
      let n = h ? +h : 0;
      if (!n) { const buf = await res.buffer().catch(()=>null); n = buf ? buf.length : 0; }
      const t = res.request().resourceType();
      const k = t === 'script' ? 'js' : t === 'stylesheet' ? 'css' : t === 'font' ? 'font' : t === 'image' ? 'img' : 'other';
      bytes[k] += n;
    } catch {}
  });
  await p.evaluateOnNewDocument(() => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  const t0 = Date.now();
  await p.goto('http://localhost:4173' + route, { waitUntil: 'networkidle2', timeout: 60000 });
  const load = Date.now() - t0;
  const m = await p.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const paints = Object.fromEntries(performance.getEntriesByType('paint').map(e => [e.name, Math.round(e.startTime)]));
    const lcp = performance.getEntriesByType('largest-contentful-paint').pop();
    return { domContentLoaded: Math.round(nav.domContentLoadedEventEnd||0), load: Math.round(nav.loadEventEnd||0), fcp: paints['first-contentful-paint'] ?? null, lcp: lcp ? Math.round(lcp.startTime) : null };
  });
  const total = Object.values(bytes).reduce((a,c)=>a+c,0);
  console.log(`${route.padEnd(11)} reqs=${String(reqs).padStart(3)} transfer=${(total/1024).toFixed(0)}KB (js ${(bytes.js/1024).toFixed(0)} / css ${(bytes.css/1024).toFixed(0)}) FCP=${m.fcp}ms LCP=${m.lcp}ms DCL=${m.domContentLoaded}ms wall=${load}ms`);
  await p.close();
}
await b.close();
