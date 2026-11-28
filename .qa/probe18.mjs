import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1000 });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
});
await p.goto('http://localhost:5173/settings', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,4000));
const info = await p.evaluate(()=>{
  const sec = document.querySelector('section.nd-card');
  const h2 = document.querySelector('#set-appearance');
  const cs = sec ? getComputedStyle(sec) : null;
  const h2cs = h2 ? getComputedStyle(h2) : null;
  return {
    sections: document.querySelectorAll('section.nd-card').length,
    secOpacity: cs?.opacity, secTransform: cs?.transform, secAnim: cs?.animationName, secDisplay: cs?.display, secHeight: cs?.height,
    h2Color: h2cs?.color, h2Opacity: h2cs?.opacity, h2Text: h2?.textContent,
    tokens: { ink: getComputedStyle(document.querySelector('.nik-desktop')).getPropertyValue('--nd-ink'), text: getComputedStyle(document.querySelector('.nik-desktop')).getPropertyValue('--nd-text') },
    bodyText: document.body.innerText.slice(0,400).replace(/\n+/g,' | '),
  };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
