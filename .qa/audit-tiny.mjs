import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
for(const route of ['/blog','/privacy','/upgrade']){
  const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{sessionStorage.setItem('niknote:pricing-popup:session','1');localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));});
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1000));
  const t=await p.evaluate(()=>[...document.querySelectorAll('button,a[href],input,select,textarea')].filter(el=>{
    const r=el.getBoundingClientRect(); if(!r.width||!r.height) return false;
    if(getComputedStyle(el).position==='fixed') return false;
    return r.height<24||r.width<24;
  }).map(el=>({tag:el.tagName, inline:getComputedStyle(el).display==='inline', text:(el.innerText||el.getAttribute('aria-label')||'').trim().slice(0,30), h:Math.round(el.getBoundingClientRect().height), w:Math.round(el.getBoundingClientRect().width)})));
  console.log(`\n=== ${route}`); t.forEach(x=>console.log(`   ${x.tag} ${x.w}x${x.h} display-inline=${x.inline} "${x.text}"`));
  await p.close();
}
await b.close();
