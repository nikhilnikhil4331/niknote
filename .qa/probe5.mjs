import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
for (const [name, w, h] of [['1920', 1920, 1080], ['2560', 2560, 1300]]) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true,analytics:false,marketing:false})); localStorage.setItem('niknote.workspace.theme','light'); localStorage.setItem('niknote.desktop.sidebar','false'); } catch {} });
  await p.goto('http://localhost:5173/home', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r=>setTimeout(r,2600));
  await p.screenshot({ path: `/tmp/wide-${name}.png` });
  const m = await p.evaluate(() => {
    const d = document.querySelector('.nk-dash'); const main = document.getElementById('nd-main');
    return { dashLeft: d?.getBoundingClientRect().left, dashW: d?.getBoundingClientRect().width, mainLeft: main?.getBoundingClientRect().left, mainW: main?.getBoundingClientRect().width, vw: innerWidth };
  });
  console.log(name, JSON.stringify(m));
  await p.close();
}
await b.close();
