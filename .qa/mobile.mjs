import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const [, , url, outDir, theme = 'light', w = '390'] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'], headless: 'shell' });
const page = await browser.newPage();
await page.setViewport({ width: +w, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('niknote.site.theme', t); } catch {} }, theme);
await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 1200));
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find(b => /essential only/i.test(b.textContent || ''));
  if (btn) btn.click();
  document.querySelectorAll('.nks-reveal').forEach(n => n.setAttribute('data-hidden', 'false'));
});
await new Promise(r => setTimeout(r, 400));
for (const [name, sel] of [['playground','#playground'],['features','#features'],['editorial','section[aria-labelledby="nks-editorial-heading"]'],['how','#product'],['pricing','#pricing'],['faq','#faq'],['final','section[aria-labelledby="nks-final-heading"]'],['footer','footer.nks-footer']]) {
  const el = await page.$(sel);
  if (el) await el.screenshot({ path: `${outDir}/${name}.png` });
}
// mobile nav open state
await page.evaluate(() => document.querySelector('.nks-nav-toggle')?.click());
await new Promise(r => setTimeout(r, 350));
await page.screenshot({ path: `${outDir}/nav-open.png` });
const navInfo = await page.evaluate(() => {
  const panel = document.querySelector('.nks-mobile-panel');
  const cs = panel ? getComputedStyle(panel) : null;
  return { hidden: panel?.hasAttribute('hidden'), display: cs?.display, h: panel?.getBoundingClientRect().height };
});
console.log(JSON.stringify(navInfo));
await browser.close();
