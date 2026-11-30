import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});
await p.goto('http://localhost:4173/skills',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1400));
const info=await p.evaluate(()=>{
  // widest element by scrollWidth/offsetWidth
  let widest={w:0,tag:'',cls:''};
  for(const el of document.querySelectorAll('*')){
    const r=el.getBoundingClientRect();
    if(r.width>widest.w){ widest={w:Math.round(r.width), tag:el.tagName, cls:(el.className||'').toString().slice(0,90), right:Math.round(r.right)}; }
  }
  const bodyStyle=getComputedStyle(document.body);
  const htmlStyle=getComputedStyle(document.documentElement);
  // elements whose min-width could force width
  const forced=[...document.querySelectorAll('*')].filter(el=>{
    const cs=getComputedStyle(el);
    if(cs.minWidth==='0px'||cs.minWidth==='auto') return false;
    const r=el.getBoundingClientRect();
    return r.width>400;
  }).slice(0,5).map(el=>({tag:el.tagName, minW:getComputedStyle(el).minWidth, w:Math.round(el.getBoundingClientRect().width), cls:(el.className||'').toString().slice(0,50)}));
  return {widest, bodyW:bodyStyle.width, htmlW:htmlStyle.width, bodyMinW:bodyStyle.minWidth, forced, iw:window.innerWidth};
});
console.log(JSON.stringify(info,null,2).slice(0,1600));
await b.close();
