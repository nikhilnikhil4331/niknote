import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false})); localStorage.setItem('niknote.workspace.theme','light'); } catch {} });
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise(r=>setTimeout(r,2600));
const out = await p.evaluate(() => {
  const keys = Object.keys(localStorage);
  const guest = localStorage.getItem('niknote.offline.guest.v1');
  const seed = [
    { id: 'd1', title: 'Photosynthesis — unit 4', blocks: [{ type: 'p', text: 'Light reactions happen in the thylakoid membrane. Chlorophyll absorbs 430 and 662 nm.' }] },
  ] as any;
  const rows = seed.map((d) => ({ ...d, _ownerId: JSON.parse(guest).id }));
  localStorage.setItem('niknote.mobile.notebooks.v1', JSON.stringify(rows));
  localStorage.setItem('niknote.local-notes.legacy-owner.v1', JSON.parse(guest).id);
  return { keys, guest: guest ? JSON.parse(guest).id : null };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
