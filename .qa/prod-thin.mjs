import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
});
for (const r of ['/board','/achievements','/scan-notes','/pdf-editor']) {
  await p.goto('http://localhost:4173'+r, { waitUntil:'networkidle2', timeout:45000 });
  await new Promise(x=>setTimeout(x,1800));
  const t = await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').trim().slice(0,220));
  console.log(`${r.padEnd(15)} | ${t}`);
}
// landing nav targets
await p.goto('http://localhost:4173/', { waitUntil:'networkidle2', timeout:45000 });
await new Promise(x=>setTimeout(x,1200));
const nav = await p.evaluate(()=>[...document.querySelectorAll('header a, nav a')].map(a=>`${a.innerText.trim()}=${a.getAttribute('href')}`).slice(0,14));
console.log('NAV:', nav.join(' | '));
await b.close();
