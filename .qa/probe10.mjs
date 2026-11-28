import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true})); localStorage.setItem('niknote.workspace.theme','light'); });
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise(r=>setTimeout(r,2400));
for (const vw of [1440, 1280, 1024]) {
  await p.setViewport({ width: vw, height: 900 });
  await new Promise(r=>setTimeout(r,300));
  await p.evaluate(() => document.querySelector('[data-theme-pref]')?.click());
  await new Promise(r=>setTimeout(r,400));
  const m = await p.evaluate(() => { const el=document.querySelector('.nd-theme-menu'); if(!el) return null; const r=el.getBoundingClientRect(); return {left:r.left,right:r.right,vw:innerWidth,overflowRight: Math.max(0, r.right - innerWidth), overflowLeft: Math.max(0, -r.left)}; });
  console.log(vw, JSON.stringify(m));
  await p.keyboard.press('Escape');
  await new Promise(r=>setTimeout(r,200));
}
await b.close();
