import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const OUT='docs/screenshots/v2'; fs.mkdirSync(OUT,{recursive:true});
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });

const mk = async (theme, extra = {}) => {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await p.evaluateOnNewDocument(({theme, extra}) => {
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false}));
    localStorage.setItem('niknote.workspace.theme', theme);
    for (const [k,v] of Object.entries(extra)) localStorage.setItem(k, v);
  }, { theme, extra });
  await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r=>setTimeout(r,2400));
  return p;
};

// 21: cursor comparison (compass on) + zoom on a note card
let p = await mk('light');
const info = await p.evaluate(() => {
  const d = document.querySelector('.nik-desktop');
  return { density: d?.getAttribute('data-density'), cursor: d?.getAttribute('data-cursor') };
});
console.log('attrs', JSON.stringify(info));
await p.screenshot({ path: `${OUT}/21-compass-cursor-light.png` });
await p.close();

// dark cursor
p = await mk('dark');
await p.screenshot({ path: `${OUT}/22-compass-cursor-dark.png` });
await p.close();

// compact density
p = await mk('light', { 'niknote.desktop.density': 'compact' });
const c = await p.evaluate(() => {
  const d = document.querySelector('.nk-dash');
  return { density: document.querySelector('.nik-desktop')?.getAttribute('data-density'), pad: getComputedStyle(d).padding };
});
console.log('compact', JSON.stringify(c));
await p.screenshot({ path: `${OUT}/23-density-compact.png` });
await p.close();

// system cursor restored
p = await mk('light', { 'niknote.desktop.cursor': 'system' });
console.log('systemcursor', await p.evaluate(() => document.querySelector('.nik-desktop')?.getAttribute('data-cursor')));
await p.close();
await b.close();
