import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES=['/','/home','/notebooks','/settings','/habit','/money','/tasks','/calendar','/focus','/templates','/shared','/trash','/ai','/playground','/upgrade','/blog','/pdf-editor','/scan-notes','/board','/achievements','/flashcards','/history','/documents','/pdf-tools'];
const report=[];
for(const route of ROUTES){
  const p=await b.newPage(); await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(()=>{
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
    window.__toast=[]; // installed before app boot
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1200));
  // Snapshot buttons with their accessible names + positions
  const btns = await p.evaluate(()=>[...document.querySelectorAll('button:not([disabled])')]
    .map((el,i)=>({i, name:(el.getAttribute('aria-label')||el.innerText||el.title||'').trim().replace(/\s+/g,' ').slice(0,45)}))
    .filter(o=>o.name && !/cookie|accept all|close|dismiss/i.test(o.name)));
  const dead=[];
  for(const o of btns.slice(0,14)){
    const before = await p.evaluate(()=>location.pathname+location.search);
    const w0 = await p.evaluate(()=>document.body.innerText.length);
    try{
      const handles = await p.$$('button:not([disabled])');
      if(!handles[o.i]) continue;
      const box = await handles[o.i].boundingBox();
      if(!box) continue;
      await p.evaluate(()=>{window.__mut=false; new MutationObserver(()=>window.__mut=true).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true}); setTimeout(()=>{},0);});
      await handles[o.i].click();
      await new Promise(r=>setTimeout(r,700));
      const after = await p.evaluate(()=>({path:location.pathname+location.search, len:document.body.innerText.length, mut:window.__mut,
        dialog: !!document.querySelector('[role=dialog],[role=alertdialog]'), toast: !!document.querySelector('[data-sonner-toast],[role=status]')}));
      if(after.path===before && after.len===w0 && !after.mut && !after.dialog && !after.toast) dead.push(o.name);
      // re-navigate to reset state between clicks
      if(after.path!==before){ await p.goto('http://localhost:4173'+route,{waitUntil:'domcontentloaded'}); await new Promise(r=>setTimeout(r,600)); }
    }catch(e){ /* ignore detached */ }
  }
  if(dead.length){console.log(`\n${route}: ${dead.length} no-op`);dead.forEach(d=>console.log('   ·',d));}
  report.push({route,checked:Math.min(14,btns.length),dead:dead.length});
  await p.close();
}
console.log('\nTOTAL no-op clicks:',report.reduce((a,c)=>a+c.dead,0),'across',report.filter(r=>r.dead).length,'routes');
await b.close();
