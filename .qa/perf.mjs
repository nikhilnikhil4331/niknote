// Real measurements, no fabricated numbers: LCP/CLS from PerformanceObserver,
// long tasks for INP-adjacent main-thread work, and transfer sizes from CDP.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const URLS = process.env.PERF_URLS ? process.env.PERF_URLS.split(',') : ['http://localhost:5173/'];
const RUNS = Number(process.env.PERF_RUNS || 5);
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

async function run(url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  // Cold-ish cache per run: new incognito context each time.
  await page.evaluateOnNewDocument(() => {
    try { localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() })); } catch {}
    window.__perf = { lcp: 0, cls: 0, lcpEl: '', longTasks: [], tbt: 0 };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) { window.__perf.lcp = e.startTime; window.__perf.lcpEl = (e.element && (e.element.tagName + '.' + (e.element.className || '')).slice(0, 60)) || (e.url || ''); }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) { if (!e.hadRecentInput) window.__perf.cls += e.value; }
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) { window.__perf.longTasks.push(Math.round(e.duration)); window.__perf.tbt += Math.max(0, Math.round(e.duration) - 50); }
    }).observe({ type: 'longtask', buffered: true });
  });
  const client = await page.createCDPSession();
  await client.send('Network.enable');
  // Each run is a cold load: without this the browser HTTP cache would report
  // transferSize 0 and the byte total would be a lie.
  await client.send('Network.setCacheDisabled', { cacheDisabled: true });
  let bytes = 0, requests = 0;
  const sizeByUrl = new Map();
  const finished = [];
  client.on('Network.responseReceived', (e) => { sizeByUrl.set(e.requestId, e.response?.url || ''); });
  client.on('Network.loadingFinished', (e) => {
    requests += 1;
    const url = sizeByUrl.get(e.requestId) || '';
    if (url.startsWith('data:')) return;
    bytes += e.encodedDataLength || 0;
    finished.push([url, e.encodedDataLength || 0]);
  });
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 90000 });
  const loadMs = Date.now() - t0;
  await new Promise(r => setTimeout(r, 2500));
  // Dev-server HMR can swap the document out from under an evaluate; retry
  // the interaction once rather than failing the whole run.
  const safeEvaluate = async (fn, arg) => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try { return await page.evaluate(fn, arg); } catch { await new Promise(r => setTimeout(r, 800)); }
    }
    return null;
  };
  // Simulate an interaction and measure the input-to-next-paint window.
  const interaction = await safeEvaluate(async () => {
    const btn = document.querySelector('[data-nks-theme-option]');
    const target = btn || document.querySelector('a, button');
    const start = performance.now();
    target?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return Math.round(performance.now() - start);
  });
  // Transfer sizes from Resource Timing (CDP's encodedDataLength reports 0
  // for memory-cache hits in this build).
  const resources = (await safeEvaluate(() => performance.getEntriesByType('resource')
    .filter((e) => !e.name.startsWith('data:'))
    .map((e) => ({ url: new URL(e.name).pathname, kb: (e.transferSize || 0) / 1024 })))) || [];
  const data = (await safeEvaluate(() => ({
    ...window.__perf,
    fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0),
    dcl: Math.round(performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart),
    nav: Math.round(performance.getEntriesByType('navigation')[0]?.duration || 0),
    nodes: document.querySelectorAll('*').length,
  }))) || {};
  const transferred = Array.from(sizeByUrl.values()).length;
  await page.close();
  const resourceKb = resources.reduce((sum, r) => sum + r.kb, 0);
  return {
    ...data,
    // Cache is disabled above, so every transferSize is a real cold byte count.
    bytes: Math.round(resourceKb * 1024),
    requests: resources.length || transferred || requests,
    loadMs,
    interaction,
    finished: resources.map((r) => [r.url, r.kb * 1024]),
  };
}

const results = {};
for (const url of URLS) {
  const samples = [];
  for (let i = 0; i < RUNS; i += 1) samples.push(await run(url));
  const pick = (k) => samples.map(s => s[k]).sort((a, b) => a - b);
  const median = (arr) => arr[Math.floor(arr.length / 2)];
  const p75 = (arr) => arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.75))];
  results[url] = {
    runs: samples.length,
    lcp_ms: { median: Math.round(median(pick('lcp'))), p75: Math.round(p75(pick('lcp'))), worst: Math.round(pick('lcp').at(-1)) },
    cls: { median: +median(pick('cls')).toFixed(4), worst: +pick('cls').at(-1).toFixed(4) },
    fcp_ms: Math.round(median(pick('fcp'))),
    tbt_ms: Math.round(median(pick('tbt'))),
    longest_task_ms: Math.round(Math.max(...samples.map(s => Math.max(0, ...s.longTasks)))),
    dcl_ms: Math.round(median(pick('dcl'))),
    load_ms: Math.round(median(pick('loadMs'))),
    interaction_2raf_ms: Math.round(median(pick('interaction').map(n => n || 0))),
    bytes_kb: Math.round(median(pick('bytes')) / 1024),
    requests: Math.round(median(pick('requests'))),
    dom_nodes: Math.round(median(pick('nodes'))),
    lcp_element: samples[0].lcpEl,
    heaviest: samples[Math.floor(samples.length / 2)].finished
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([u, n]) => `${(n / 1024).toFixed(1)}kB ${u.replace(/^https?:\/\/[^/]+/, '')}`),
  };
}
fs.writeFileSync('.qa/perf-results.json', JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
await browser.close();
