import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const shots = [['/home','p-home'],['/notebooks','p-notes'],['/settings','p-settings'],['/','p-landing']];
for (const [route, name] of shots) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 950, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument(() => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
    const now = new Date().toISOString();
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
    localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify([
      {id:'a1',title:'Product roadmap Q4',blocks:[{id:'b',type:'text',content:'Focus areas for the quarter: onboarding, offline mode, and a faster editor.'}],created_at:now,updated_at:now,_ownerId:'local-guest-qa'},
      {id:'a2',title:'Design system notes',blocks:[{id:'b',type:'text',content:'Coral is the single accent. Paper is warm, ink is near-black.'}],created_at:now,updated_at:now,_ownerId:'local-guest-qa'},
    ]));
    localStorage.setItem('niknote.local-notes.legacy-owner.v1','local-guest-qa');
  });
  await p.goto('http://localhost:4173' + route, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 2200));
  if (route === '/settings') {
    const h = await p.evaluate(() => Math.min(document.getElementById('nd-main')?.scrollHeight + 70 || 1100, 2400));
    await p.setViewport({ width: 1440, height: h, deviceScaleFactor: 1.5 });
    await new Promise(r => setTimeout(r, 900));
  }
  await p.screenshot({ path: `/tmp/${name}.png` });
  console.log('shot', name);
  await p.close();
}
await b.close();
