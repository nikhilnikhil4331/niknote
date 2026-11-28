import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const OUT = 'public/images/site';
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'], headless: 'shell', defaultViewport: { width: 1440, height: 880, deviceScaleFactor: 1 } });

const stops = [
  {
    id: 'tour-editor', route: '/editor/new', wait: 3600,
    async setup(page) {
      // Seed through the editor's own hand-off channel (the same one the
      // workspace uses). After the guest workspace exists the hand-off is
      // accepted; a reload lets it land, exactly like a real "open note".
      const seeded = await page.evaluate(async () => {
        const now = Date.now();
        const b = (type, content) => ({ id: `${type}-${Math.random().toString(36).slice(2, 9)}`, type, content, createdAt: now, updatedAt: now });
        const blocks = [
          b('heading', 'Photosynthesis — revision'),
          b('text', '6CO2 + 6H2O + light → C6H12O6 + 6O2'),
          b('text', 'chloroplast · chlorophyll · glucose'),
          b('text', 'Remember: light in, sugar out.'),
        ];
        // find the guest/account owner id the app is actually using
        let ownerId = null;
        try {
          for (let i = 0; i < localStorage.length; i += 1) {
            const key = localStorage.key(i) || '';
            const m = key.match(/^sb-.*-auth-token$/);
            if (m) {
              const raw = JSON.parse(localStorage.getItem(key) || 'null');
              ownerId = raw?.user?.id || raw?.currentSession?.user?.id || null;
            }
          }
          const offlineGuest = JSON.parse(localStorage.getItem('niknote.offline-guest-user.v1') || 'null');
          ownerId = ownerId || offlineGuest?.id || null;
        } catch {}
        sessionStorage.setItem('niknote-mobile-open', JSON.stringify({
          ownerId: ownerId || undefined,
          title: 'Photosynthesis — revision',
          blocks,
          style: 'ruled',
          font: 'caveat',
          inkColor: 'blue',
        }));
        return { ownerId, ids: Object.keys(localStorage).filter(k => /auth|guest|notebook|notes/i.test(k)).slice(0, 6) };
      });
      console.log('seed', JSON.stringify(seeded));
      await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
      await new Promise(r => setTimeout(r, 4200));
      // The page preview sits under "Handwriting & pages" in the inspector;
      // opening it shows the real rendered handwriting page this app exports.
      await page.evaluate(() => {
        const summary = [...document.querySelectorAll('summary')].find(s => /Handwriting & pages/i.test(s.textContent || ''));
        if (summary && !summary.parentElement?.hasAttribute('open')) summary.click();
      });
      await new Promise(r => setTimeout(r, 900));
      await page.evaluate(() => {
        const exportBtn = [...document.querySelectorAll('button')].find(b => /Export handwritten PDF/i.test(b.textContent || ''));
        if (exportBtn) exportBtn.click();
      });
      // The export actually runs and mounts the rendered handwriting page in
      // the DOM. Screenshot that element on its own: this is the product's
      // real output, not a mockup.
      await new Promise(r => setTimeout(r, 700));
      const captured = await page.evaluate(() => {
        const box = document.querySelector('.nn-writing-export-mount, [data-export-page="true"]');
        if (!box) return null;
        // The export mount renders off-screen for html2canvas; bring it into
        // the viewport so the camera can see the real page.
        box.style.position = 'fixed';
        box.style.inset = '0 auto auto 0';
        box.style.zIndex = '99999';
        box.style.background = '#FFFDF5';
        box.style.transform = 'none';
        box.style.opacity = '1';
        box.style.visibility = 'visible';
        box.style.left = '0';
        box.style.top = '0';
        // The app's own toast ("Preparing your handwritten PDF…") overlays the
        // page during export; hide toasts for a clean capture of the page.
        document.querySelectorAll('[data-sonner-toaster], [data-sonner-toast], .sonner-toast').forEach((n) => { n.style.display = 'none'; });
        const pageEl = box.querySelector('[data-export-page="true"]') || box;
        return { rect: pageEl.getBoundingClientRect().toJSON(), tag: pageEl.tagName, cls: pageEl.className };
      });
      console.log('mount', JSON.stringify(captured));
      await new Promise(r => setTimeout(r, 500));
      const exportPage = await page.$('.nn-writing-export-mount [data-export-page="true"]') || await page.$('[data-export-page="true"]');
      if (exportPage) {
        await exportPage.screenshot({ path: `${OUT}/tour-handwriting.jpg`, type: 'jpeg', quality: 88 });
        console.log('export page captured');
      }
      await new Promise(r => setTimeout(r, 1800));
    },
  },
  { id: 'tour-workspace', route: '/home', wait: 3200 },
  { id: 'tour-playground', route: '/playground', wait: 3200 },
  {
    id: 'tour-pdf', route: '/pdf-editor', wait: 2500,
    setup(page) {
      return page.evaluate(async () => {
        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        const el = [...document.querySelectorAll('button, a')].find(b => /sample/i.test(b.textContent || ''));
        if (el) el.click();
        await sleep(2600);
      });
    },
  },
];

for (const stop of stops) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message.slice(0, 120)));
  await page.evaluateOnNewDocument(() => {
    try {
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({ essential: true, analytics: false, marketing: false, timestamp: new Date().toISOString() }));
      localStorage.setItem('niknote_optional_analytics', 'declined');
    } catch {}
  });
  await page.goto('http://localhost:5173' + stop.route + '', { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await new Promise(r => setTimeout(r, stop.wait));
  if (stop.setup) await stop.setup(page).catch(e => errs.push('setup: ' + e.message));
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: `${OUT}/${stop.id}.jpg`, type: 'jpeg', quality: 86, fullPage: false });
  console.log(stop.id, 'ok', errs.slice(0, 2));
  await page.close();
}
await browser.close();
