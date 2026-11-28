import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const OUT='docs/screenshots/v2'; fs.mkdirSync(OUT,{recursive:true});
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const p = await b.newPage();
await p.setViewport({ width: 620, height: 300, deviceScaleFactor: 2 });
const mk = (fill, stroke) => `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26' viewBox='0 0 26 26'><path d='M4 2.6 4 19.4 8.6 15.1 11.7 21.6 14.6 20.3 11.5 13.9 17.6 13.4Z' fill='%23${fill}' stroke='%23${stroke}' stroke-width='1.6' stroke-linejoin='round'/><path d='M20.1 3.4 21.2 6.3 24.1 7.4 21.2 8.5 20.1 11.4 19 8.5 16.1 7.4 19 6.3Z' fill='%23ffd84d' stroke='%23${stroke}' stroke-width='1.1' stroke-linejoin='round'/></svg>")`;
await p.setContent('<!doctype html><html><body style="margin:0;font-family:system-ui"></body></html>', { waitUntil: 'load' });
await p.evaluate((light, dark) => {
  document.body.style.cssText = 'margin:0;font-family:system-ui;display:grid;grid-template-columns:1fr 1fr;height:300px';
  const panel = (label, sub, bg, fg, img, border) => {
    const wrap = document.createElement('div');
    wrap.style.cssText = `background:${bg};display:grid;place-items:center;gap:14px;border-right:${border}`;
    const t = document.createElement('div');
    t.textContent = label;
    t.style.cssText = `font:600 12px system-ui;letter-spacing:.1em;text-transform:uppercase;color:${fg}`;
    const box = document.createElement('div');
    box.style.cssText = `width:120px;height:120px;display:grid;place-items:center;border:1px dashed ${fg}55;border-radius:12px`;
    const art = document.createElement('div');
    art.style.cssText = 'width:52px;height:52px;transform:scale(2)';
    art.style.backgroundImage = img;
    art.style.backgroundRepeat = 'no-repeat';
    art.style.backgroundSize = '26px 26px';
    box.appendChild(art);
    const s = document.createElement('div');
    s.textContent = sub;
    s.style.cssText = `font:500 11px system-ui;color:${fg}`;
    wrap.append(t, box, s);
    return wrap;
  };
  document.body.append(
    panel('Paper Studio', '26 × 26 px · hotspot 4,3', '#f7f4ee', '#7a7568', light, '1px solid #e2ddd2'),
    panel('Midnight Studio', 'Same pointer, re-inked', '#111420', '#8b93a5', dark, '0'),
  );
}, mk('f7f4ee','171313'), mk('e9edf5','0d1420'));
await new Promise(r=>setTimeout(r,400));
await p.screenshot({ path: `${OUT}/24-compass-pointer.png` });
await b.close();
console.log('cursor sheet written');
