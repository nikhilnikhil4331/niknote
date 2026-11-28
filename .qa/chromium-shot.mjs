import fs from 'node:fs';
import path from 'node:path';
// Re-screenshot one PNG image file into a smaller JPEG via Chromium, since
// ImageMagick refuses the very tall captures in this sandbox.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
const [src, dest, width] = process.argv.slice(2);
const b64 = fs.readFileSync(src).toString('base64');
const page = await browser.newPage();
await page.setViewport({ width: Number(width) || 1440, height: 900 });
await page.setContent(`<style>html,body{margin:0;background:#fff}img{display:block;width:${Number(width) || 1440}px;height:auto}</style><img src="data:image/png;base64,${b64}">`);
await page.waitForNetworkIdle?.({ idleTime: 200 }).catch(() => {});
await new Promise(r => setTimeout(r, 800));
const el = await page.$('img');
await el.screenshot({ path: dest, type: 'jpeg', quality: 80 });
const stats = fs.statSync(dest);
console.log(path.basename(dest), Math.round(stats.size / 1024) + 'kB');
await browser.close();
