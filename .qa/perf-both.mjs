// Like-for-like comparison of the base commit and the redesign, both on the
// Vite dev server (the only runtime both trees can share here), using
// Chromium's own Performance domain rather than in-page observers.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const TARGETS = [
  { name: 'before (base commit ce891cc)', url: 'http://localhost:5199/' },
  { name: 'after (redesign)', url: 'http://localhost:5173/' },
];
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });

async function measure(url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument(() => {
    try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() })); } catch {}
  });
  const client = await page.createCDPSession();
  await client.send('Performance.enable');
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 120000 });
  const load = Date.now() - t0;
  await new Promise(r => setTimeout(r, 3000));
  const { metrics } = await client.send('Performance.getMetrics');
  const get = (n) => metrics.find(m => m.name === n)?.value ?? 0;
  const paint = await page.evaluate(() => {
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      fcp: Math.round(fcp?.startTime || 0),
      domContentLoaded: Math.round(nav?.domContentLoadedEventEnd || 0),
      loadEvent: Math.round(nav?.loadEventEnd || 0),
      navDuration: Math.round(nav?.duration || 0),
    };
  }).catch(() => ({}));
  const result = {
    url,
    networkIdle_ms: load,
    ...paint,
    scriptDuration_ms: Math.round(get('ScriptDuration') * 1000),
    layoutDuration_ms: Math.round(get('LayoutDuration') * 1000),
    styleDuration_ms: Math.round(get('RecalcStyleDuration') * 1000),
    taskDuration_ms: Math.round(get('TaskDuration') * 1000),
    jsHeapUsed_mb: +(get('JSHeapUsedSize') / 1048576).toFixed(1),
    domNodes: get('Nodes'),
    layoutCount: get('LayoutCount'),
  };
  await page.close();
  return result;
}

const out = {};
for (const target of TARGETS) {
  const runs = [];
  for (let i = 0; i < 5; i += 1) runs.push(await measure(target.url));
  const med = (k) => {
    const vals = runs.map(r => r[k]).filter(v => typeof v === 'number').sort((a, b) => a - b);
    return vals.length ? Math.round(vals[Math.floor(vals.length / 2)]) : null;
  };
  out[target.name] = {
    runs: runs.length,
    fcp_ms: med('fcp'),
    networkIdle_ms: med('networkIdle_ms'),
    domContentLoaded_ms: med('domContentLoaded'),
    loadEvent_ms: med('loadEvent'),
    script_ms: med('scriptDuration_ms'),
    layout_ms: med('layoutDuration_ms'),
    task_ms: med('taskDuration_ms'),
    jsHeapUsed_mb: runs.map(r => r.jsHeapUsed_mb).sort((a, b) => a - b)[2],
    domNodes: med('domNodes'),
  };
}
fs.writeFileSync('.qa/perf-compare.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
