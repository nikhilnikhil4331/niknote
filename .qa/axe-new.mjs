import puppeteer from 'puppeteer-core';

import fs from 'node:fs';
const axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const b = await puppeteer.launch({ executablePath: '/tmp/chromium/chromium', args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless: 'shell' });
const routes = ['/','/landing','/home','/notebooks','/settings','/habit','/money','/tasks','/calendar','/focus','/templates','/trash','/ai','/upgrade','/blog','/privacy','/documents','/achievements','/pdf-editor','/scan-notes','/board','/flashcards','/playground','/history'];
for (const theme of ['light','dark']) {
  for (const route of routes) {
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    await p.evaluateOnNewDocument((t) => {
      if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
      sessionStorage.setItem('niknote:pricing-popup:session','1');
      localStorage.setItem('niknote.pricing-popup:last-shown', String(Date.now()));
      localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
      localStorage.setItem('niknote.workspace.theme', t);
      localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
    }, theme);
    await p.goto('http://localhost:4173'+route, { waitUntil:'networkidle2', timeout:60000 });
    await new Promise(r=>setTimeout(r,2600));
    await p.addScriptTag({ content: axe });
    const v = await p.evaluate(async () => {
      const root = document.querySelector('.nik-desktop') || document.body;
      const r = await axe.run(root, { runOnly: { type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] } });
      return r.violations.map(x=>({id:x.id, impact:x.impact, nodes:x.nodes.slice(0,2).map(n=>n.target.join(' '))}));
    });
    console.log(`${theme.padEnd(5)} ${route.padEnd(12)} ${v.length} violations${v.length?' '+JSON.stringify(v):''}`);
    await p.close();
  }
}
await b.close();
