import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1000 });
await p.evaluateOnNewDocument(() => {
  if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
  const now = new Date().toISOString();
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  sessionStorage.setItem('niknote:pricing-popup:session','1');
  localStorage.setItem('niknote:pricing-popup:last-shown', String(Date.now()));
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([
    {id:'a1',title:'Product roadmap Q4',blocks:[{id:'b',type:'text',content:'x'}],created_at:now,updated_at:now,_ownerId:'local-guest-qa'},
    {id:'a2',title:'Design system notes',blocks:[{id:'b',type:'text',content:'y'}],created_at:now,updated_at:now,_ownerId:'local-guest-qa'},
    {id:'a3',title:'Reading list',blocks:[{id:'b',type:'text',content:'z'}],created_at:now,updated_at:now,_ownerId:'local-guest-qa'},
  ]));
  localStorage.setItem('niknote.local-notes.legacy-owner.v1','local-guest-qa');
});
await p.goto('http://localhost:8080/notebooks', { waitUntil:'networkidle2', timeout:60000 });
await new Promise(r=>setTimeout(r,2500));

// 1. tick two rows via the checkboxes
const checks = await p.$$('.nk-row-check');
console.log('checkboxes rendered:', checks.length);
if (checks.length >= 2) { await checks[0].click(); await checks[1].click(); }
await new Promise(r=>setTimeout(r,700));
const bulk = await p.evaluate(() => {
  const bar = document.querySelector('.nk-bulkbar');
  return { present: !!bar, text: bar?.innerText.replace(/\n+/g,' | '), btns: bar ? bar.querySelectorAll('button').length : 0 };
});
console.log('BULK:', JSON.stringify(bulk));
await p.screenshot({ path: '/tmp/feat-bulk.png' });

// 2. command palette-less quick capture: dispatch the shortcut
await p.keyboard.down('Control'); await p.keyboard.down('Shift');
await p.keyboard.press('Space');
await p.keyboard.up('Shift'); await p.keyboard.up('Control');
await new Promise(r=>setTimeout(r,800));
const cap = await p.evaluate(() => {
  const dlg = document.querySelector('[aria-labelledby="nk-capture-title"]');
  const input = document.querySelector('.nk-capture-input');
  return { open: !!dlg, focused: document.activeElement?.className || null, placeholder: input?.placeholder };
});
console.log('CAPTURE:', JSON.stringify(cap));
await p.screenshot({ path: '/tmp/feat-capture.png' });

// 3. type + save, then confirm the note exists
await p.keyboard.type('Buy graph paper');
await p.keyboard.press('Enter');
await new Promise(r=>setTimeout(r,1500));
const after = await p.evaluate(() => ({
  closed: !document.querySelector('.nk-capture-input'),
  notes: [...document.querySelectorAll('.nd-table tbody tr')].map(t=>t.innerText.split('\t')[0].trim()),
  toast: document.body.innerText.includes('Saved to your notes'),
}));
console.log('AFTER SAVE:', JSON.stringify(after));
await b.close();
