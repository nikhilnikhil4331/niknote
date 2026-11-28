import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
for (const [name, theme] of [['settings-light','light'], ['settings-dark','dark']]) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1.5 });
  await p.evaluateOnNewDocument((t) => {
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme', t);
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  }, theme);
  await p.goto('http://localhost:5173/settings', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r=>setTimeout(r,2600));
  const info = await p.evaluate(()=>({ h1: document.querySelector('h1')?.textContent, ovf: document.documentElement.scrollWidth - document.documentElement.clientWidth, rows: document.querySelectorAll('.nk-set-row').length }));
  console.log(name, JSON.stringify(info));
  // The shell scrolls <main>, not the document, so fullPage misses content.
  const h = await p.evaluate(() => {
    const m = document.getElementById('nd-main');
    if (m) { m.scrollTop = 0; return m.scrollHeight; }
    return document.body.scrollHeight;
  });
  await p.setViewport({ width: 1440, height: Math.min(Math.max(h + 60, 1000), 2400), deviceScaleFactor: 1.5 });
  await new Promise(r=>setTimeout(r,600));
  await p.screenshot({ path: `/tmp/${name}.png` });
  await p.close();
}
await b.close();
