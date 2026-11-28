import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const [, , url, out, w = '1440', h = '900', theme = 'light', full = 'false'] = process.argv;
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  headless: 'shell', defaultViewport: { width: +w, height: +h },
});
const page = await browser.newPage();
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message.slice(0, 300)));
await page.evaluateOnNewDocument((t) => {
  try { localStorage.setItem('niknote.site.theme', t); } catch {}
}, theme);
await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 }).catch(e => errs.push('NAV ' + e.message));
await new Promise(r => setTimeout(r, 2200));
// force reveal
await page.evaluate(() => document.querySelectorAll('.nn-reveal').forEach(n => n.setAttribute('data-hidden','false')));
await new Promise(r => setTimeout(r, 700));
const info = await page.evaluate(() => ({
  title: document.title,
  h: document.documentElement.scrollHeight,
  theme: document.querySelector('.nks-site')?.getAttribute('data-nks-theme'),
  hasSite: !!document.querySelector('.nks-site'),
  sections: [...document.querySelectorAll('section[id]')].map(s => s.id),
  metrics: (() => { const s = document.querySelector('.nks-site'); if (!s) return null; const c = getComputedStyle(s); return { bg: c.backgroundColor, font: c.fontFamily, display: c.getPropertyValue('--nks-display') }; })(),
  fontsLoaded: document.fonts ? [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).filter((v,i,a)=>a.indexOf(v)===i).slice(0,14) : [],
}));
await page.screenshot({ path: out, fullPage: full === 'true' });
console.log(JSON.stringify({ info, errs }, null, 1));
await browser.close();
