// Route-by-route runtime audit: console errors, page errors, failed requests,
// broken internal links, images without dimensions, and real layout metrics.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const BASE = 'http://localhost:5173';
const OUT = '.qa/deepscan';
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  '/', '/home', '/notebooks', '/playground', '/ai', '/calendar', '/tasks',
  '/habit', '/focus', '/money', '/templates', '/shared', '/trash',
  '/settings', '/appearance', '/account-details', '/upgrade', '/login',
  '/blog', '/faq', '/privacy', '/terms', '/refunds', '/support',
  '/scan-notes', '/pdf-editor', '/board', '/achievements', '/archive',
];

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const report = [];
for (const route of ROUTES) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errors = [];
  const warns = [];
  const failed = [];
  page.on('console', (m) => {
    const t = m.type();
    const text = m.text().slice(0, 300);
    if (t === 'error') errors.push(text);
    else if (t === 'warning') warns.push(text);
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 300)));
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.includes('favicon')) failed.push(`${r.failure()?.errorText} ${u.slice(0, 160)}`);
  });
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false }));
      localStorage.setItem('niknote.workspace.theme', 'light');
    } catch { /* ignore */ }
  });
  let status = 0;
  try {
    const res = await page.goto(BASE + route, { waitUntil: 'networkidle2', timeout: 60000 });
    status = res?.status() ?? 0;
    await new Promise((r) => setTimeout(r, 2200));
  } catch (e) {
    errors.push('NAV: ' + String(e).slice(0, 200));
  }
  const info = await page.evaluate(() => {
    const root = document.querySelector('.nik-desktop, .nn-mobile, #root > *') || document.body;
    const h1 = [...document.querySelectorAll('h1')].map((h) => h.textContent.trim().slice(0, 90));
    const links = [...document.querySelectorAll('a[href]')].map((a) => ({
      href: a.getAttribute('href'), text: (a.textContent || '').trim().slice(0, 60),
    }));
    const imgs = [...document.querySelectorAll('img')].map((i) => ({
      src: (i.currentSrc || i.src || '').slice(-70), w: i.naturalWidth, h: i.naturalHeight, alt: i.getAttribute('alt'),
    })).filter((i) => i.w === 0 || i.h === 0 || i.alt === null);
    const buttons = [...document.querySelectorAll('button')].filter((b) => !(b.textContent || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title')).length;
    return {
      title: document.title.slice(0, 80),
      h1,
      bodyLen: document.body.innerText.trim().length,
      overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      links: links.length,
      internalLinks: links.filter((l) => l.href && l.href.startsWith('/')),
      badImgs: imgs,
      unlabelledButtons: buttons,
      shell: !!document.querySelector('.nik-desktop'),
      mobile: !!document.querySelector('.nn-mobile'),
    };
  });
  report.push({ route, status, ...info, errors: [...new Set(errors)].slice(0, 8), warns: [...new Set(warns)].slice(0, 6), failed: [...new Set(failed)].slice(0, 6) });
  console.log(route, status, `h1:${info.h1.length}`, `err:${errors.length}`, `ovf:${info.overflowX}`, `body:${info.bodyLen}`);
  await page.close();
}
fs.writeFileSync(`${OUT}/routes.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log('\nwrote .qa/deepscan/routes.json');
