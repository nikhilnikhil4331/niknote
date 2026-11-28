import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const [, , url, outDir, theme = 'light'] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const sizes = [320, 375, 390, 768, 1024, 1440, 1920];
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'], headless: 'shell', defaultViewport: null });
const report = [];
for (const width of sizes) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('niknote.site.theme', t); } catch {} }, theme);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 1200));
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find(b => /essential only/i.test(b.textContent || ''));
    if (btn) btn.click();
    document.querySelectorAll('.nks-reveal').forEach(n => n.setAttribute('data-hidden', 'false'));
  });
  await new Promise(r => setTimeout(r, 300));
  const data = await page.evaluate(() => {
    const docW = document.documentElement.clientWidth;
    const bad = [];
    document.querySelectorAll('.nks-site *').forEach((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width > 0 && (r.right > docW + 2 || r.left < -2) && cs.position !== 'fixed' && !el.closest('.nks-hero-env, .nks-final-cta')) {
        bad.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').slice(0,2).join('.')} ${Math.round(r.left)}..${Math.round(r.right)}`);
      }
    });
    // touch target audit
    const small = [];
    document.querySelectorAll('.nks-site a, .nks-site button, .nks-site input[type=range], .nks-site .nks-chip, .nks-site .nks-swatch').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24)) {
        small.push(`${el.tagName.toLowerCase()}.${(el.className||'').toString().split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    });
    return { docW, scrollW: document.documentElement.scrollWidth, bad: bad.slice(0, 8), small: [...new Set(small)].slice(0, 10) };
  });
  report.push({ width, ...data });
  await page.screenshot({ path: `${outDir}/w${width}.png`, fullPage: false });
  await page.close();
}
console.log(JSON.stringify(report, null, 1));
await browser.close();
