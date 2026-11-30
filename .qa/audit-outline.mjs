import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
for(const route of ['/focus','/history','/documents']){
  const p=await b.newPage(); await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(()=>{
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1200));
  const hs=await p.evaluate(()=>[...document.querySelectorAll('h1,h2,h3,h4')].map(h=>`h${h.tagName[1]}: ${h.innerText.trim().slice(0,40)} @${h.className.toString().slice(0,30)}`));
  console.log(`\n=== ${route}`);hs.forEach(h=>console.log('   '+h));
  await p.close();
}
await b.close();
