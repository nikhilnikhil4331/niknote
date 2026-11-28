// Real axe-core audit of the homepage in both themes and at a phone width.
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const axeSource = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox'], headless: 'shell' });
const CASES = [
  { name: 'light-1440', theme: 'light', w: 1440, h: 900, mobile: false },
  { name: 'dark-1440', theme: 'dark', w: 1440, h: 900, mobile: false },
  { name: 'light-390', theme: 'light', w: 390, h: 844, mobile: true },
  { name: 'dark-390', theme: 'dark', w: 390, h: 844, mobile: true },
];
const report = {};
for (const c of CASES) {
  const page = await browser.newPage();
  await page.setViewport({ width: c.w, height: c.h, isMobile: c.mobile, hasTouch: c.mobile });
  await page.evaluateOnNewDocument((theme) => {
    try {
      localStorage.setItem('niknote.site.theme', theme);
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
    } catch {}
  }, c.theme);
  await page.goto('http://localhost:4173/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1400));
  // Reveal every section so "hidden" content is audited too, and open the FAQ.
  await page.evaluate(async () => {
    document.querySelectorAll('.nks-reveal').forEach((n) => n.classList.add('nks-reveal--in'));
    document.querySelectorAll('[data-reveal="pending"]').forEach((n) => n.setAttribute('data-reveal', 'in'));
    window.scrollTo(0, document.body.scrollHeight);
  });
  await new Promise(r => setTimeout(r, 1200));
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise(r => setTimeout(r, 600));
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    });
    return {
      violations: r.violations.map((v) => ({
        id: v.id, impact: v.impact, help: v.help, count: v.nodes.length,
        samples: v.nodes.slice(0, 3).map((n) => ({ target: n.target, summary: (n.failureSummary || '').split('\n').slice(0, 3).join(' ') })),
      })),
      incomplete: r.incomplete.map((v) => ({ id: v.id, count: v.nodes.length })),
      passes: r.passes.length,
    };
  });
  report[c.name] = result;
  console.log(c.name, 'violations:', result.violations.length, 'passes:', result.passes);
  for (const v of result.violations) console.log('  -', v.impact, v.id, v.count, '|', v.help);
  await page.close();
}
fs.writeFileSync('.qa/a11y-results.json', JSON.stringify(report, null, 2));
await browser.close();
