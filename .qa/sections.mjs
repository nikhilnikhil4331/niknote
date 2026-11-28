import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const [, , url, outDir, theme = 'light', w = '1440', h = '900'] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell', defaultViewport: { width: +w, height: +h, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' && !/ERR_CONNECTION_CLOSED|Failed to fetch/.test(m.text())) errs.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 200)));
await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('niknote.site.theme', t); } catch {} }, theme);
const target = url;
await page.goto(target, { waitUntil: 'networkidle2', timeout: 60000 }).catch(e => errs.push('NAV ' + e.message));
await new Promise(r => setTimeout(r, 1200));
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find(b => /essential only/i.test(b.textContent || ''));
  if (btn) btn.click();
  document.querySelectorAll('.nks-reveal').forEach(n => n.setAttribute('data-hidden', 'false'));
});
await new Promise(r => setTimeout(r, 400));
const shots = [
  ['hero', 'section[aria-labelledby="nks-hero-heading"]'],
  ['playground', '#playground'],
  ['features', '#features'],
  ['editorial', 'section[aria-labelledby="nks-editorial-heading"]'],
  ['how', '#product'],
  ['tour', 'section[aria-labelledby="nks-tour-heading"]'],
  ['pricing', '#pricing'],
  ['faq', '#faq'],
  ['final', 'section[aria-labelledby="nks-final-heading"]'],
  ['footer', 'footer.nks-footer'],
];
for (const [name, sel] of shots) {
  const el = await page.$(sel);
  if (!el) { errs.push('MISSING ' + sel); continue; }
  await el.screenshot({ path: `${outDir}/${name}.png` }).catch(e => errs.push(name + ': ' + e.message));
}
const overflow = await page.evaluate(() => {
  const docW = document.documentElement.clientWidth;
  const bad = [];
  document.querySelectorAll('.nks-site *').forEach((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (r.width > 0 && (r.right > docW + 2 || r.left < -2) && cs.position !== 'fixed' && !el.closest('.nks-hero-env, .nks-final-cta')) {
      bad.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').slice(0,2).join('.')} → ${Math.round(r.left)}..${Math.round(r.right)}`);
    }
  });
  return { docW, scrollW: document.documentElement.scrollWidth, bad: bad.slice(0, 10) };
});
console.log(JSON.stringify({ errs, overflow }, null, 1));
await browser.close();
