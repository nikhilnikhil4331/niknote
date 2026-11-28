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
// list all buttons
const btns = await p.evaluate(() => [...document.querySelectorAll('button')].map((x,i)=>`${i}: ${(x.textContent||'').trim().slice(0,40)}`).filter(s=>s.length>4));
console.log("BUTTONS:", JSON.stringify(btns.slice(0,40), null, 1));
// click "Write a note"
await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x=>/write a note/i.test(x.textContent||''));
  b?.click();
});
await new Promise(r=>setTimeout(r,2500));
console.log("URL after write-a-note:", p.url());
console.log("keys:", await p.evaluate(()=>Object.keys(localStorage)));
console.log("body sample:", (await p.evaluate(()=>document.body.innerText)).slice(0,300).replace(/\n+/g,' | '));
await b.close();
