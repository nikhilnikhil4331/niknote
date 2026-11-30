import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
for(const route of ['/','/home','/notebooks','/ai','/upgrade','/blog']){
  const p=await b.newPage(); await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(()=>{
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,900));
  // tab through first 25 stops, capture whether the focused element has a visible outline
  const res={stops:0,invisible:[],trapped:false,names:[]};
  for(let i=0;i<25;i++){
    await p.keyboard.press('Tab');
    const s=await p.evaluate(()=>{
      const el=document.activeElement; if(!el||el===document.body) return null;
      const cs=getComputedStyle(el);
      const hasOutline = (cs.outlineStyle!=='none' && parseFloat(cs.outlineWidth)>0) || cs.boxShadow!=='none';
      const name=(el.getAttribute('aria-label')||el.innerText||el.getAttribute('title')||el.tagName).trim().slice(0,32);
      return {name, hasOutline, tag:el.tagName, rect:el.getBoundingClientRect().width>0};
    });
    if(!s) break;
    res.stops++;
    if(!s.hasOutline && s.rect) res.invisible.push(s.name);
    if(res.names.includes(s.name)) { res.trapped=true; break; }
    res.names.push(s.name);
  }
  console.log(`${route.padEnd(12)} stops=${res.stops} noVisibleFocus=${res.invisible.length} ${res.invisible.slice(0,3).join(' | ')}${res.trapped?' [LOOP]':''}`);
  await p.close();
}
await b.close();
