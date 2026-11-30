import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p = await b.newPage(); await p.setViewport({width:1440,height:900});
await p.evaluateOnNewDocument(()=>{
  sessionStorage.setItem('niknote:pricing-popup:session','1');
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.workspace.theme','light');
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});
async function check(from, label){
  await p.goto('http://localhost:4173'+from,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1000));
  const before=await p.evaluate(()=>location.pathname);
  // find by exact accessible text using JS click (avoids coordinate/stale-handle issues)
  const clicked = await p.evaluate((txt)=>{
    const el=[...document.querySelectorAll('button,a')].find(e=>(e.innerText||'').trim().startsWith(txt));
    if(!el) return false; el.click(); return true;
  }, label);
  await new Promise(r=>setTimeout(r,900));
  const after=await p.evaluate(()=>location.pathname);
  console.log(`${from.padEnd(12)} click "${label}" found=${clicked} → ${after} ${after!==before?'OK':'** NO NAV **'}`);
}
await check('/habit','Money Tracker');
await check('/money','Habit Tracker');
await check('/focus','Templates');
await check('/calendar','AI Assistant');
await check('/documents','Image');
await b.close();
