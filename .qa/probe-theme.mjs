import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1500));
const res = await page.evaluate(() => {
  const siteBefore = document.querySelector('.nks-site');
  const groups = document.querySelectorAll('.nks-theme');
  const log = [];
  groups.forEach((g, i) => log.push(`group${i} inNav=${!!g.closest('header')} buttons=${g.querySelectorAll('button').length}`));
  return { siteCount: document.querySelectorAll('.nks-site').length, groups: log, attr: siteBefore.getAttribute('data-nks-theme'), navGroups: document.querySelectorAll('header .nks-theme').length, panelGroups: document.querySelectorAll('.nks-mobile-panel .nks-theme').length };
});
console.log(res);
await browser.close();
