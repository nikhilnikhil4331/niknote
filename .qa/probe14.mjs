import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded','1');
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([{ id:'n1', title:'Palette Probe Note', blocks:[{id:'b',type:'text',content:'hello world'}], created_at:new Date().toISOString(), updated_at:new Date().toISOString(), _ownerId:'local-guest-qa' }]));
  localStorage.setItem('niknote.local-notes.legacy-owner.v1','local-guest-qa');
});
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r=>setTimeout(r,2800));
await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control');
await new Promise(r=>setTimeout(r,900));
const box = await p.evaluate(()=>{
  const el = document.querySelector('.nd-cmd-backed');
  if(!el) return null;
  const r = el.getBoundingClientRect();
  return {
    rect: {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)},
    opacity: getComputedStyle(el).opacity,
    transform: getComputedStyle(el).transform,
    visible: r.width>0 && r.height>0,
    inputs: [...el.querySelectorAll('input')].map(i=>({ph:i.placeholder, focus: document.activeElement===i})),
    text: el.innerText.slice(0,300).replace(/\n+/g,' | '),
    kids: el.children.length,
  };
});
console.log('PALETTE BOX:', JSON.stringify(box, null, 1));
// focus + type
await p.evaluate(()=>{ const i=document.querySelector('.nd-cmd-backed input'); i?.focus(); });
await p.keyboard.type('palette');
await new Promise(r=>setTimeout(r,900));
const after = await p.evaluate(()=>{
  const el = document.querySelector('.nd-cmd-backed');
  return { text: el?.innerText.slice(0,500).replace(/\n+/g,' | '), value: el?.querySelector('input')?.value };
});
console.log('AFTER TYPING:', JSON.stringify(after, null, 1));
await p.screenshot({ path: '/tmp/palette-probe.png' });
await b.close();
