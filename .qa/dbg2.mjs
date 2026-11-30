import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
for (const route of ['/skills','/home','/marketplace']) {
  const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3});
  await p.evaluateOnNewDocument(()=>{
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1200));
  const m=await p.evaluate(()=>({iw:window.innerWidth, sw:document.documentElement.scrollWidth, vp:document.querySelector('meta[name=viewport]')?.content}));
  console.log(route, 'innerWidth=',m.iw,'scrollWidth=',m.sw,'meta=',m.vp, m.sw>m.iw+2?'** OVERFLOW **':'ok');
  await p.close();
}
await b.close();
