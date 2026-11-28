import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });

const mk = async (theme='light') => {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.evaluateOnNewDocument((t) => {
    localStorage.clear();
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme', t);
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  }, theme);
  return p;
};

// A) THEME: does picking Midnight actually switch + persist?
{
  const p = await mk();
  await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r=>setTimeout(r,2800));
  const before = await p.evaluate(()=>({ dark: document.documentElement.classList.contains('dark'), pref: localStorage.getItem('niknote.workspace.theme'), studio: document.documentElement.getAttribute('data-nks-studio') }));
  await p.evaluate(()=>document.querySelector('[data-theme-pref]')?.click());
  await new Promise(r=>setTimeout(r,500));
  const menuOpen = await p.evaluate(()=>!!document.querySelector('.nd-theme-menu'));
  const picked = await p.evaluate(()=>{
    const opt=[...document.querySelectorAll('[role="menuitemradio"]')].find(x=>/midnight/i.test(x.textContent||''));
    if(!opt) return {found:false, roles:[...document.querySelectorAll('[role]')].map(e=>e.getAttribute('role')).slice(0,10)};
    opt.click(); return {found:true};
  });
  await new Promise(r=>setTimeout(r,800));
  const after = await p.evaluate(()=>({ dark: document.documentElement.classList.contains('dark'), pref: localStorage.getItem('niknote.workspace.theme'), studio: document.documentElement.getAttribute('data-nks-studio'), cls: document.documentElement.className }));
  await p.reload({ waitUntil: 'networkidle2' });
  await new Promise(r=>setTimeout(r,2500));
  const reloaded = await p.evaluate(()=>({ dark: document.documentElement.classList.contains('dark'), pref: localStorage.getItem('niknote.workspace.theme'), studio: document.documentElement.getAttribute('data-nks-studio') }));
  console.log('A) THEME', JSON.stringify({ before, menuOpen, picked, after, reloaded }, null, 1));
  await p.close();
}

// B) ADD TASK from dashboard
{
  const p = await mk();
  await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r=>setTimeout(r,2800));
  const before = await p.evaluate(()=>({ tasks: JSON.parse(localStorage.getItem('niknote.desktop.tasks.v1')||'[]').length, url: location.pathname }));
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>/add a task/i.test(x.textContent||'')); b?.click(); });
  await new Promise(r=>setTimeout(r,1500));
  const mid = await p.evaluate(()=>({
    url: location.pathname,
    inputs: [...document.querySelectorAll('input,textarea')].map(i=>({ph:i.placeholder, type:i.type, visible: i.offsetParent!==null})).filter(i=>i.ph),
    dialogs: [...document.querySelectorAll('[role="dialog"], dialog, .nd-modal')].length,
    tasks: JSON.parse(localStorage.getItem('niknote.desktop.tasks.v1')||'[]').length,
  }));
  console.log('B) ADD TASK', JSON.stringify({ before, mid }, null, 1));
  await p.close();
}

// C) CMD+K palette content
{
  const p = await mk();
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([{ id:'n1', title:'Palette Probe Note', blocks:[{id:'b',type:'text',content:'hello world'}], created_at:new Date().toISOString(), updated_at:new Date().toISOString(), _ownerId:'local-guest-qa' }]));
    localStorage.setItem('niknote.local-notes.legacy-owner.v1','local-guest-qa');
  });
  await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(r=>setTimeout(r,2800));
  await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control');
  await new Promise(r=>setTimeout(r,900));
  const st = await p.evaluate(()=>({ open: !!document.querySelector('.nd-cmd-backed'), cls: [...document.querySelectorAll('[class*="nd-cmd"]')].map(e=>e.className).slice(0,8), text: document.body.innerText.slice(0,200).replace(/\n+/g,' | ') }));
  await p.keyboard.type('palette');
  await new Promise(r=>setTimeout(r,900));
  const res = await p.evaluate(()=>({ items: [...document.querySelectorAll('.nd-cmd-item,[role="option"],[class*="nd-cmd-item"]')].map(e=>e.textContent.trim().slice(0,60)), body: document.body.innerText.slice(0,400).replace(/\n+/g,' | ') }));
  console.log('C) PALETTE', JSON.stringify({ st, res }, null, 1));
  await p.close();
}
await b.close();
