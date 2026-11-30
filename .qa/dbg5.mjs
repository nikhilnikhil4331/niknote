import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});
await p.goto('http://localhost:4173/skills',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1400));
const res=await p.evaluate(()=>{
  const main=document.querySelector('main');
  const out=[];
  const walk=(el, depth)=>{
    const r=el.getBoundingClientRect();
    if(r.right>392 && r.width>0){
      out.push({d:depth,tag:el.tagName,w:Math.round(r.width),right:Math.round(r.right),cls:(el.className||'').toString().slice(0,60),txt:(el.textContent||'').trim().slice(0,30)});
    }
    for(const c of el.children) walk(c,depth+1);
  };
  walk(main,0);
  // deepest offenders are the true source
  return out.slice(-10);
});
res.forEach(o=>console.log(`d${o.d} ${o.tag} w=${o.w} right=${o.right} "${o.txt}"\n   ${o.cls}`));
await b.close();
