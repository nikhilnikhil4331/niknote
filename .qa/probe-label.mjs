import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  sessionStorage.setItem('niknote:pricing-popup:session','1');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
});
await p.goto('http://localhost:4173/home', { waitUntil:'networkidle2', timeout:60000 });
await new Promise(r=>setTimeout(r,2000));
console.log(await p.evaluate(() => {
  const el = document.querySelector('.nd-profile-button');
  return { ariaLabel: el?.getAttribute('aria-label'), visibleText: el?.innerText.replace(/\n+/g,' | ') };
}));
await p.goto('http://localhost:4173/templates', { waitUntil:'networkidle2', timeout:60000 });
await new Promise(r=>setTimeout(r,2000));
console.log(await p.evaluate(() => {
  const el = document.querySelector('.nd-tpl-open');
  return { ariaLabel: el?.getAttribute('aria-label'), visibleText: el?.innerText.replace(/\s+/g,' ').trim() };
}));
await b.close();
