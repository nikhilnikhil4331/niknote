import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
for (const route of ['/upgrade','/account-details','/history','/achievements']) {
  const p = await b.newPage(); await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(() => {
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent', JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1', JSON.stringify({ id:'g', aud:'authenticated', role:'authenticated', email:'', app_metadata:{provider:'local_guest'}, user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true}, is_anonymous:true }));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1500));
  const list = await p.evaluate(()=>[...document.querySelectorAll('button')]
    .filter(b=>!b.innerText.trim()&&!b.getAttribute('aria-label')&&!b.title)
    .map(b=>({ cls:(b.className||'').toString().slice(0,70), html:b.outerHTML.slice(0,220).replace(/\s+/g,' '), parent:(b.closest('[class]')||b).parentElement?.className?.toString().slice(0,60) })));
  console.log(`\n=== ${route} (${list.length})`);
  list.forEach(l=>console.log('  HTML:', l.html + '\n  PARENT:', l.parent));
  await p.close();
}
await b.close();
