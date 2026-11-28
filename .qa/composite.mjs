// Builds before → after comparison sheets from real captures of both builds.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'docs/screenshots/v2';
const b64 = (p) => `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

async function sheet(file, title, sub, beforePath, afterPath, beforeLabel, afterLabel, w = 1400) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5 });
  await page.setContent(`<!doctype html><html><body></body></html>`, { waitUntil: 'load' });
  await page.evaluate((cfg) => {
    document.head.insertAdjacentHTML('beforeend', `<style>
      *{box-sizing:border-box} body{margin:0;background:#f7f4ee;font-family:'DM Sans',system-ui,-apple-system,sans-serif;color:#171313;padding:26px 26px 30px}
      h1{margin:0;font-size:19px;font-weight:800;letter-spacing:-.02em}
      .sub{margin:5px 0 18px;font-size:12.5px;color:#6f6a60;max-width:760px;line-height:1.5}
      .row{display:grid;grid-template-columns:1fr 1fr;gap:16px}
      figure{margin:0}
      .cap{display:flex;align-items:center;gap:7px;margin-bottom:7px;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}
      .dot{width:7px;height:7px;border-radius:99px}
      .b .dot{background:#ad2f45}.b .cap{color:#ad2f45}
      .a .dot{background:#2f6b45}.a .cap{color:#2f6b45}
      img{display:block;width:100%;border-radius:10px;border:1px solid #ddd7ca;background:#fff}
      .a img{border-color:#171313;box-shadow:0 2px 10px rgba(23,19,19,.12)}
    </style>`);
    document.body.innerHTML = `
      <h1>${cfg.title}</h1>
      <p class="sub">${cfg.sub}</p>
      <div class="row">
        <figure class="b"><div class="cap"><span class="dot"></span>Before — ${cfg.beforeLabel}</div><img src="${cfg.before}"></figure>
        <figure class="a"><div class="cap"><span class="dot"></span>After — ${cfg.afterLabel}</div><img src="${cfg.after}"></figure>
      </div>`;
  }, { title, sub, before: b64(beforePath), after: b64(afterPath), beforeLabel, afterLabel });
  await new Promise((r) => setTimeout(r, 700));
  const h = await page.evaluate(() => document.body.getBoundingClientRect().height);
  await page.setViewport({ width: w, height: Math.ceil(h) + 2, deviceScaleFactor: 1.5 });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: file });
  await page.close();
  console.log('wrote', path.basename(file));
}

await sheet(
  `${OUT}/25-before-after-home.png`,
  'Dashboard — before and after',
  'Same route, same seeded workspace, same 1440×900 viewport. The old dashboard truncated five of seven quick-action labels and split analytics into two competing cards.',
  `${OUT}/_before/home-light.png`, `${OUT}/01-home-light.png`,
  'pre-2.0 workspace', 'Signature Workspace',
);

await sheet(
  `${OUT}/26-before-after-analytics.png`,
  'Analytics — before and after',
  'The brief asked for one adaptive analytics surface. "Productivity Overview" and "Focus Insights" used to be two cards with two headings; Focus insights is now a view inside a single card.',
  `${OUT}/_before/analytics-light.png`, `${OUT}/05-home-analytics-light.png`,
  'two cards, two headings', 'one card, two views',
);

await browser.close();
