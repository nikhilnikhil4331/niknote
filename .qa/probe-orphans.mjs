import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
for (const r of ['/habit','/money','/focus','/tasks']) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 800 });
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  await p.goto('http://localhost:4173'+r, { waitUntil:'networkidle2', timeout:45000 });
  await new Promise(x=>setTimeout(x,1600));
  const d = await p.evaluate(()=>({
    hasShell: !!document.querySelector('.nd-sidebar'),
    breadcrumb: document.querySelector('.nd-crumbs')?.innerText.replace(/\n/g,' ') ?? null,
    maxWidth: Math.round(Math.max(...[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().width>0).map(e=>e.getBoundingClientRect().right))),
    h1: document.querySelector('h1')?.innerText.trim().slice(0,30),
  }));
  console.log(`${r.padEnd(9)} shell=${String(d.hasShell).padEnd(5)} crumb=${String(d.breadcrumb).padEnd(18)} h1=${d.h1} rightEdge=${d.maxWidth}`);
  await p.close();
}
await b.close();
