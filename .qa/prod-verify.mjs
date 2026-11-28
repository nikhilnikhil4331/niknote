import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const ROUTES = ['/','/home','/notebooks','/notebooks?archived=1','/settings','/appearance','/account-details','/trash','/tasks','/calendar','/focus','/money','/templates','/shared','/ai','/playground','/blog','/privacy','/terms','/refunds','/upgrade','/faq','/support','/pdf-editor','/scan-notes','/habit','/money','/templates','/board','/achievements'];
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const fails = [];
for (const route of ROUTES) {
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0,90)));
  await p.evaluateOnNewDocument(() => {
    if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s','1');
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  await p.goto('http://localhost:4173' + route, { waitUntil: 'networkidle2', timeout: 45000 });
  await new Promise(r => setTimeout(r, 1400));
  const info = await p.evaluate(() => ({
    h1: document.querySelector('h1')?.innerText?.trim().slice(0,44) ?? null,
    h1n: document.querySelectorAll('h1').length,
    body: document.body.innerText.replace(/\s+/g,' ').trim().length,
    notFound: /Page Not Found/i.test(document.body.innerText),
    ovf: document.documentElement.scrollWidth > window.innerWidth + 1,
    path: location.pathname,
  }));
  const bad = info.notFound || info.body < 90 || info.ovf || errs.length;
  if (bad) fails.push({ route, ...info, errs });
  console.log(`${bad?'FAIL':'ok  '} ${route.padEnd(24)} -> ${info.path.padEnd(16)} h1=${info.h1n} body=${info.body}${info.notFound?' NOTFOUND':''}${info.ovf?' OVF':''}${errs.length?' ERR:'+errs[0]:''}`);
  await p.close();
}
console.log(`\n${ROUTES.length - fails.length}/${ROUTES.length} clean`);
if (fails.length) console.log(JSON.stringify(fails, null, 1));
await b.close();
