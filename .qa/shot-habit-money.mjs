import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless: 'shell' });
const seed = () => {
  if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded','1');
  const now = new Date();
  localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'local-guest-qa', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  sessionStorage.setItem('niknote:pricing-popup:session','1');
  localStorage.setItem('niknote:pricing-popup:last-shown', String(Date.now()));
  // money fixtures
  const d = (off) => { const x = new Date(now); x.setDate(x.getDate()-off); return x.toISOString().slice(0,10); };
  localStorage.setItem('niknote.money.v1.local', JSON.stringify({
    txs: [
      { id:'t1', kind:'income', amount:45000, category:'Income', note:'Monthly salary', occurred_on:d(12), account:'Bank', to_account:null },
      { id:'t2', kind:'expense', amount:1250, category:'Food', note:'Groceries', occurred_on:d(1), account:'UPI', to_account:null },
      { id:'t3', kind:'expense', amount:320, category:'Transport', note:'Auto to college', occurred_on:d(2), account:'Cash', to_account:null },
      { id:'t4', kind:'expense', amount:899, category:'Bills', note:'Phone recharge', occurred_on:d(4), account:'UPI', to_account:null },
      { id:'t5', kind:'expense', amount:2400, category:'Study', note:'Reference books', occurred_on:d(6), account:'Card', to_account:null },
      { id:'t6', kind:'expense', amount:150, category:'Food', note:'Chai + samosa', occurred_on:d(0), account:'Cash', to_account:null },
    ],
    goals: [{ id:'g1', name:'New laptop', target:60000, saved:18500 }],
    bills: [], currency:'INR', budget: 8000,
  }));
};
const targets = [['/habit','habit'],['/money','money']];
for (const [route,name] of targets) {
  for (const theme of ['light','dark']) {
    const p = await b.newPage();
    await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.4 });
    await p.evaluateOnNewDocument(seed);
    await p.evaluateOnNewDocument((t)=>localStorage.setItem('niknote.workspace.theme', t), theme);
    await p.goto('http://localhost:8080'+route, { waitUntil:'networkidle2', timeout:60000 });
    await new Promise(r=>setTimeout(r,3000));
    const info = await p.evaluate(()=>{
      const m = document.getElementById('nd-main');
      return {
        shell: !!document.querySelector('.nd-sidebar'),
        crumb: document.querySelector('.nd-crumbs')?.innerText.replace(/\n/g,' ') ?? null,
        h1: document.querySelector('h1')?.innerText,
        h1n: document.querySelectorAll('h1').length,
        ovf: document.documentElement.scrollWidth > window.innerWidth + 1,
        scrollH: m ? Math.min(m.scrollHeight + 70, 2200) : 900,
        body: document.body.innerText.replace(/\s+/g,' ').trim().length,
        err: window.__err || null,
      };
    });
    console.log(`${name}-${theme}`, JSON.stringify({shell:info.shell, crumb:info.crumb, h1:info.h1, h1n:info.h1n, ovf:info.ovf, body:info.body}));
    if (theme==='light') { await p.setViewport({width:1440,height:info.scrollH,deviceScaleFactor:1.4}); await new Promise(r=>setTimeout(r,700)); }
    await p.screenshot({ path: `/tmp/${name}-${theme}.png` });
    await p.close();
  }
}
await b.close();
