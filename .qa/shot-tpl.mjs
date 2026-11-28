import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 950, deviceScaleFactor: 1.3 });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  sessionStorage.setItem('niknote:pricing-popup:session','1');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
});
await p.goto('http://localhost:4173/templates', { waitUntil:'networkidle2', timeout:60000 });
await new Promise(r=>setTimeout(r,2600));
// hover a card so the quick-create badge reveals itself
const card = await p.$('.nd-tpl-card');
if (card) await card.hover();
await new Promise(r=>setTimeout(r,600));
const info = await p.evaluate(() => ({
  cards: document.querySelectorAll('.nd-tpl-card').length,
  openBtns: document.querySelectorAll('.nd-tpl-open').length,
  quickBtns: document.querySelectorAll('.nd-tpl-quick').length,
  nested: [...document.querySelectorAll('.nd-tpl-open button, .nd-tpl-open a, .nd-tpl-open [role=button]')].length,
  ovf: document.documentElement.scrollWidth > window.innerWidth + 1,
}));
console.log(JSON.stringify(info));
await p.screenshot({ path: '/tmp/tpl-cards.png' });
await b.close();
