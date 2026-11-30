import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES=['/skills','/integrations','/marketplace','/workflows','/agents/plan'];
for (const route of ROUTES) {
  const p=await b.newPage();
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1400));
  const m=await p.evaluate(()=>{
    const vw=window.innerWidth;
    const overflow=[...document.querySelectorAll('*')].filter(el=>{
      const r=el.getBoundingClientRect();
      const cs=getComputedStyle(el);
      return r.width>0 && (r.right>vw+2||r.left<-2) && cs.position!=='fixed' && cs.overflow!=='hidden' && !el.closest('[aria-hidden="true"]');
    }).slice(0,3).map(el=>el.tagName+'.'+el.className.toString().split(' ').slice(0,2).join('.'));
    const small=[...document.querySelectorAll('button,a[href]')].filter(el=>{
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height) return false;
      if(getComputedStyle(el).display==='inline') return false;
      return r.height<24||r.width<24;
    }).length;
    return {scrollW:document.documentElement.scrollWidth, vw, overflow, small};
  });
  const horiz=m.scrollW>m.vw+2;
  console.log(`${route.padEnd(14)} scrollW=${m.scrollW}/${m.vw}${horiz?' HSCROLL':''} tiny=${m.small}${m.overflow.length?' ovf:'+m.overflow.join(','):''}`);
  // keyboard: first 18 tab stops must have a visible outline
  let invisible=0, stops=0;
  for(let i=0;i<18;i++){
    await p.keyboard.press('Tab');
    const s=await p.evaluate(()=>{
      const el=document.activeElement; if(!el||el===document.body) return null;
      const cs=getComputedStyle(el);
      return { ok: (cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0)||cs.boxShadow!=='none', w:el.getBoundingClientRect().width>0 };
    });
    if(!s) break; stops++; if(!s.ok && s.w) invisible++;
  }
  console.log(`               keyboard stops=${stops} noVisibleFocus=${invisible}`);
  await p.close();
}
await b.close();
