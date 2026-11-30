import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});
await p.goto('http://localhost:4173/skills',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1400));
const res = await p.evaluate(()=>{
  const iw = window.innerWidth;
  const wide=[];
  for(const el of document.querySelectorAll('*')){
    const r=el.getBoundingClientRect();
    if(r.width<=0) continue;
    // any element that is at least as wide as the reported viewport
    if(r.width>=iw-1){
      const cs=getComputedStyle(el);
      wide.push({tag:el.tagName, cls:(el.className||'').toString().slice(0,80), w:Math.round(r.width),
                 pos:cs.position, display:cs.display, right:Math.round(r.right), left:Math.round(r.left),
                 inlineW: el.style.width, depth: (()=>{let d=0,n=el;while(n=n.parentElement)d++;return d;})()});
    }
  }
  // also: the narrowest ancestor whose scrollWidth > clientWidth
  const scrollers=[];
  for(const el of document.querySelectorAll('*')){
    if(el.scrollWidth > el.clientWidth + 2 && el.clientWidth>0){
      scrollers.push({tag:el.tagName, cls:(el.className||'').toString().slice(0,60), sw:el.scrollWidth, cw:el.clientWidth});
    }
  }
  return {iw, wide: wide.slice(0,10), scrollers: scrollers.slice(0,6)};
});
console.log('innerWidth', res.iw);
console.log('\n-- elements as wide as the viewport --');
res.wide.forEach(w=>console.log(` d${w.depth} ${w.tag} w=${w.w} pos=${w.pos} left=${w.left} right=${w.right} inline="${w.inlineW}"\n     ${w.cls}`));
console.log('\n-- horizontal scrollers --');
res.scrollers.forEach(s=>console.log(` ${s.tag} sw=${s.sw} cw=${s.cw} ${s.cls}`));
await b.close();
