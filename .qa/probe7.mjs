import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 900 });
await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise(r=>setTimeout(r,1500));
console.log(JSON.stringify(await p.evaluate(() => ({
  hoverNone: matchMedia('(hover: none)').matches,
  pointerCoarse: matchMedia('(pointer: coarse)').matches,
  pointerFine: matchMedia('(pointer: fine)').matches,
  anyHover: matchMedia('(any-hover: hover)').matches,
}))));
await b.close();
