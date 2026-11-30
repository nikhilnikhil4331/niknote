import puppeteer from 'puppeteer-core';

const b = await puppeteer.launch({ executablePath: '/tmp/chromium/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-software-rasterizer','--font-render-hinting=none'], headless: 'shell' });
const ROUTES = ['/','/home','/notebooks','/settings','/habit','/money','/tasks','/calendar','/focus','/templates','/shared','/trash','/ai','/playground','/upgrade','/account-details','/blog','/privacy','/terms','/refunds','/pdf-editor','/scan-notes','/board','/achievements','/flashcards','/history','/documents'];
const out = [];
for (const route of ROUTES) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const errs = [], warns = [], failed = [];
  p.on('pageerror', e => errs.push(String(e).slice(0,140)));
  p.on('console', m => { if (m.type()==='error' && !/supabase|fonts\.googleapis|Failed to fetch|ERR_|net::/i.test(m.text())) errs.push('console: '+m.text().slice(0,140)); if (m.type()==='warning') warns.push(m.text().slice(0,90)); });
  p.on('requestfailed', r => { const u=r.url(); if (!/supabase|fonts\.googleapis/i.test(u)) failed.push(u.split('/').pop().slice(0,60)); });
  await p.evaluateOnNewDocument(() => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote.pricing-popup:last-shown', String(Date.now()));
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  await p.goto('http://localhost:4173'+route, { waitUntil:'networkidle2', timeout:45000 });
  await new Promise(r=>setTimeout(r,1400));
  const info = await p.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    text: document.body.innerText.replace(/\s+/g,' ').trim().length,
    ovf: document.documentElement.scrollWidth > window.innerWidth + 1,
    notFound: /Page Not Found|404/i.test(document.querySelector('h1')?.innerText||''),
    deadLinks: [...document.querySelectorAll('a[href]')].filter(a=>{const h=a.getAttribute('href');return h==='#'||h==='javascript:void(0)'||h==='';}).length,
    emptyBtns: [...document.querySelectorAll('button')].filter(b=>!b.innerText.trim() && !b.getAttribute('aria-label') && !b.title).length,
  }));
  const bad = errs.length || failed.length || info.ovf || info.notFound || info.h1 !== 1;
  out.push({route, ...info, errs: errs.slice(0,2), failed: failed.slice(0,2), bad});
  if (bad) console.log(`FAIL ${route.padEnd(16)} h1=${info.h1} text=${info.text} ovf=${info.ovf} errs=${errs.slice(0,2).join(' | ')} failed=${failed.slice(0,2).join(',')}`);
  await p.close();
}
const bad = out.filter(o=>o.bad);
console.log(`\n${ROUTES.length - bad.length}/${ROUTES.length} clean`);
console.log('dead hash links total:', out.reduce((a,c)=>a+c.deadLinks,0));
console.log('unnamed buttons total:', out.reduce((a,c)=>a+c.emptyBtns,0));
await b.close();
