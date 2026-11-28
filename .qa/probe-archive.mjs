import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => {
  if (sessionStorage.getItem('s')) return;
  sessionStorage.setItem('s','1');
  const now = new Date().toISOString();
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([
    { id:'a1', title:'Archive me jaane wali', blocks:[{id:'b',type:'text',content:'x'}], created_at:now, updated_at:now, _ownerId:'local-guest-qa' },
    { id:'a2', title:'Normal note', blocks:[{id:'b',type:'text',content:'y'}], created_at:now, updated_at:now, _ownerId:'local-guest-qa' },
  ]));
  localStorage.setItem('niknote.local-notes.legacy-owner.v1','local-guest-qa');
  // a1 already archived
  localStorage.setItem('niknote.desktop.noteMeta.v1', JSON.stringify({ a1: { status:'todo', archived:true } }));
});
await p.goto('http://localhost:5173/notebooks', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,2800));
const main = await p.evaluate(()=>({ rows: [...document.querySelectorAll('.nd-table tbody tr')].map(t=>t.textContent.trim().slice(0,28)), count: document.querySelector('.nd-table tbody')?.children.length }));
await p.goto('http://localhost:5173/notebooks?archived=1', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,2800));
const arch = await p.evaluate(()=>({ rows: [...document.querySelectorAll('.nd-table tbody tr')].map(t=>t.textContent.trim().slice(0,28)), count: document.querySelector('.nd-table tbody')?.children.length, crumb: document.querySelector('.nd-crumbs')?.innerText.replace(/\n/g,' ') }));
console.log('MAIN  :', JSON.stringify(main));
console.log('ARCHIVE:', JSON.stringify(arch));
await b.close();
