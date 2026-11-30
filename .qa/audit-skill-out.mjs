import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p = await b.newPage(); await p.setViewport({width:1440,height:1000});
const reqs=[];
p.on('request', r => { if (/api\/ai|supabase\.co|openai|groq|gemini|generativelanguage/.test(r.url())) reqs.push(r.url().slice(0,90)); });
p.on('requestfailed', r => { if (/api\/ai|supabase/.test(r.url())) reqs.push('FAILED '+r.url().slice(0,80)); });
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});
await p.goto('http://localhost:4173/skills',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1200));
await p.evaluate(()=>{
  const ta=document.querySelector('textarea');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
  setter.call(ta,'Chlorophyll absorbs light. Water splits into oxygen and hydrogen.');
  ta.dispatchEvent(new Event('input',{bubbles:true}));
});
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Run skill'))?.click());
await new Promise(r=>setTimeout(r,12000));
const out = await p.evaluate(()=>{
  const pre=document.querySelector('pre');
  const txt=document.body.innerText;
  const prov=txt.match(/via (\S+)/);
  return {provider: prov?prov[1]:'(none)', first160: pre?.innerText.slice(0,160) ?? '', len: pre?.innerText.length ?? 0};
});
console.log('provider:', out.provider);
console.log('length:', out.len);
console.log('first 160 chars:\n', out.first160);
console.log('\nnetwork calls to AI/supabase:', reqs.length ? reqs.slice(0,6) : 'NONE');
await b.close();
