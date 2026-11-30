import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES = ['/','/landing','/home','/notebooks','/settings','/habit','/money','/tasks','/calendar','/focus','/templates','/shared','/trash','/ai','/ai-solver','/playground','/upgrade','/account-details','/blog','/privacy','/terms','/refunds','/pdf-editor','/scan-notes','/board','/achievements','/flashcards','/history','/documents','/login','/signup'];
for (const route of ROUTES) {
  const p = await b.newPage(); await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(() => {
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'g', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1200));
  const i = await p.evaluate(()=>({
    h1: [...document.querySelectorAll('h1')].map(h=>h.innerText.trim().slice(0,50)),
    title: document.title.slice(0,60), desc: (document.querySelector('meta[name=description]')?.content||'').slice(0,40),
    canon: document.querySelector('link[rel=canonical]')?.href?.replace('http://localhost:4173','')||'MISSING',
    og: !!document.querySelector('meta[property="og:title"]'), jsonld: document.querySelectorAll('script[type="application/ld+json"]').length,
    noNameBtns: [...document.querySelectorAll('button')].filter(b=>!b.innerText.trim()&&!b.getAttribute('aria-label')&&!b.title).map(b=>b.className.toString().slice(0,50)),
  }));
  const flag = i.h1.length!==1 ? ' <<<' : '';
  console.log(`${route.padEnd(16)} h1=${i.h1.length} [${i.h1.join(' | ')}] canon=${i.canon} og=${i.og} ld=${i.jsonld}${flag}`);
  if (i.noNameBtns.length) console.log(`    unnamed buttons: ${i.noNameBtns.join(' ;; ')}`);
  await p.close();
}
await b.close();
