import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => {
  localStorage.clear();
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
});
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,3000));
const res = await p.evaluate(async () => {
  const play = [...document.querySelectorAll('button')].find((b) => /start|play/i.test(b.getAttribute('aria-label') || b.title || ''));
  if (!play) return { err: 'no play button' };
  play.click();
  await new Promise(x=>setTimeout(x,1500));
  return {
    localStorage: localStorage.getItem('niknote.desktop.timerState.v1'),
    bodyHasPause: /pause/i.test(document.body.innerText),
    clock: [...document.querySelectorAll('*')].map(e=>e.textContent).filter(t=>/^\d\d:\d\d$/.test(t||''))[0],
  };
});
console.log(JSON.stringify(res, null, 1));
await b.close();
