import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});
await p.goto('http://localhost:4173/skills',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1400));
const info=await p.evaluate(()=>{
  const out=[];
  const walk=(el)=>{
    const r=el.getBoundingClientRect();
    if(r.width>0 && r.right>window.innerWidth+2){
      const cs=getComputedStyle(el);
      out.push({tag:el.tagName, cls:(el.className||'').toString().slice(0,70), right:Math.round(r.right), w:Math.round(r.width), pos:cs.position, ovf:cs.overflowX, parent:(el.parentElement?.className||'').toString().slice(0,40)});
    }
    for(const c of el.children) walk(c);
  };
  walk(document.body);
  return {scrollW:document.documentElement.scrollWidth, iw:window.innerWidth, offenders:out.slice(0,8)};
});
console.log('scrollW', info.scrollW, 'innerWidth', info.iw);
info.offenders.forEach(o=>console.log(` ${o.tag} w=${o.w} right=${o.right} pos=${o.pos} ovf=${o.ovf}\n   cls=${o.cls}\n   parent=${o.parent}`));
await b.close();
