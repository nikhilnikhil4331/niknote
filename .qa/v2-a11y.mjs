// Accessibility + interaction audit for the rebuilt workspace.
// Runs axe-core on the dashboard in both studios, checks keyboard order,
// verifies the theme preference survives a reload, and confirms the
// system preference is followed live.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';

const OUT = '.qa/v2';
const BASE = process.env.BASE || 'http://localhost:5173';
const AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
  headless: 'shell',
});

const results = {};

async function open(theme, emulateDark = false) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  if (emulateDark) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.evaluateOnNewDocument((t) => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
      if (t) localStorage.setItem('niknote.workspace.theme', t);
    } catch { /* blocked */ }
  }, theme);
  await page.goto(`${BASE}/home`, { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise((r) => setTimeout(r, 6000));
  await page.evaluate(() => {
    const pick = (re) => [...document.querySelectorAll('button, a, [role="button"]')]
      .find((el) => re.test(((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim()));
    (pick(/^\s*not now\s*$/i) || pick(/close pricing popup/i))?.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  return page;
}

async function axe(page, label) {
  await page.addScriptTag({ content: AXE });
  const res = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const out = await window.axe.run(document.querySelector('.nik-desktop') || document.body, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    });
    return {
      violations: out.violations.map((v) => ({
        id: v.id, impact: v.impact, help: v.help,
        nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
      })),
      passes: out.passes.length,
    };
  });
  results[label] = res;
}

// ---------- light ----------
{
  const page = await open('light');
  await axe(page, 'axeLight');

  // contrast sampling of key text pairs, measured from computed styles
  results.contrast = await page.evaluate(() => {
    const lum = (c) => {
      const [r, g, b] = c.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const parse = (s) => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    const ratio = (fg, bg) => {
      const a = lum(parse(fg)); const b = lum(parse(bg));
      return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
    };
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      let bgEl = el; let bg = cs.backgroundColor;
      while (bgEl && (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) {
        bgEl = bgEl.parentElement;
        if (!bgEl) break;
        bg = getComputedStyle(bgEl).backgroundColor;
      }
      return { color: cs.color, bg: bg || 'rgb(255,255,255)', ratio: ratio(cs.color, bg || 'rgb(255,255,255)',) };
    };
    return {
      metricLabel: pick('.nk-metric-label'),
      metricValue: pick('.nk-metric-value strong'),
      navItem: pick('.nd-nav-item'),
      navActive: pick('.nd-nav-item.is-active'),
      eyebrow: pick('.nd-eyebrow'),
      pill: pick('.nd-pill'),
      widgetTitle: pick('.nd-widget-title'),
      crumb: pick('.nd-crumb-group'),
    };
  });

  // theme persistence across a reload
  await page.evaluate(() => localStorage.setItem('niknote.workspace.theme', 'dark'));
  await page.reload({ waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1200));
  results.persisted = await page.evaluate(() => ({
    dark: document.documentElement.classList.contains('dark'),
    studio: document.documentElement.dataset.nksStudio,
  }));

  // keyboard: count real tab stops inside the shell
  results.tabStops = await page.evaluate(() => {
    const sel = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll('.nik-desktop ' + sel)].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    }).length;
  });

  await page.close();
}

// ---------- dark ----------
{
  const page = await open('dark');
  await axe(page, 'axeDark');
  await page.close();
}

// ---------- system preference is honoured ----------
{
  const page = await open(null, true); // no stored pref + OS dark
  results.systemFollows = await page.evaluate(() => ({
    dark: document.documentElement.classList.contains('dark'),
    studio: document.documentElement.dataset.nksStudio,
  }));
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await new Promise((r) => setTimeout(r, 600));
  results.systemFollowsLive = await page.evaluate(() => ({
    dark: document.documentElement.classList.contains('dark'),
    studio: document.documentElement.dataset.nksStudio,
  }));
  await page.close();
}

// ---------- cursor: the app shell must keep the native cursor ----------
{
  const page = await open('light');
  results.cursor = await page.evaluate(() => {
    const main = document.querySelector('.nk-dash');
    const cs = main ? getComputedStyle(main) : null;
    return {
      // no drawn cursor element inside the workspace
      brandedCursorMounted: Boolean(document.querySelector('.nks-cursor')),
      cursorValue: cs ? cs.cursor : null,
      // a plain content area should report auto, not a hidden cursor
      bodyCursor: getComputedStyle(document.body).cursor,
    };
  });
  await page.close();
}

fs.writeFileSync(`${OUT}/a11y.json`, JSON.stringify(results, null, 2));
await browser.close();
console.log(JSON.stringify(results, null, 2));
