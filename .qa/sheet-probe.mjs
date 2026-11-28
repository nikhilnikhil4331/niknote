import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell', defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1200));
console.log(await page.evaluate(() => {
  const sheet = document.querySelector('.nks-paper-sheet');
  const ed = sheet?.querySelector('[contenteditable]');
  const cs = ed ? getComputedStyle(ed) : null;
  return JSON.stringify({
    sheetOverflow: sheet ? getComputedStyle(sheet).overflow : null,
    sheetScroll: sheet ? sheet.scrollHeight + '/' + sheet.clientHeight : null,
    tabindex: ed?.getAttribute('tabindex'),
    editable: ed?.getAttribute('contenteditable'),
    edH: ed?.getBoundingClientRect().height,
    edFocus: (() => { try { ed?.focus(); return document.activeElement === ed; } catch { return 'err'; } })(),
    outline: cs ? cs.outlineStyle : null,
  });
}));
await browser.close();
