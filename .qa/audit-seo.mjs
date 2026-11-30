import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES=['/','/landing','/ai','/ai-solver','/pdf-editor','/pdf-tools','/blog','/privacy','/terms','/refunds','/upgrade','/habit','/money','/tasks','/calendar','/focus','/templates','/scan-notes','/board','/flashcards','/documents','/playground','/notebooks','/settings','/trash','/shared','/history','/achievements','/documents'];
const seen=new Map(); const issues=[];
for(const route of ROUTES){
  const p=await b.newPage(); await p.setViewport({width:1440,height:900});
  await p.evaluateOnNewDocument(()=>{
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,900));
  const s=await p.evaluate(()=>{
    const types=[...document.querySelectorAll('script[type="application/ld+json"]')].map(x=>{try{const j=JSON.parse(x.textContent);return (j['@graph']?j['@graph']:[j]).map(n=>n['@type']).flat().join('+');}catch(e){return 'INVALID_JSON';}});
    // heading order
    const hs=[...document.querySelectorAll('h1,h2,h3,h4')].map(h=>+h.tagName[1]);
    let skip=null; for(let i=1;i<hs.length;i++){ if(hs[i]-hs[i-1]>1){ skip=`h${hs[i-1]}→h${hs[i]}`; break; } }
    const imgs=[...document.querySelectorAll('img')];
    return {
      title: document.title, tlen: document.title.length,
      desc: (document.querySelector('meta[name=description]')?.content||'').length,
      canon: document.querySelector('link[rel=canonical]')?.href||'',
      ng: document.querySelector('meta[name=robots]')?.content||'',
      og: !!(document.querySelector('meta[property="og:title"]')&&document.querySelector('meta[property="og:image"]')),
      tw: !!document.querySelector('meta[name="twitter:card"]'),
      ld: types, skip,
      imgNoAlt: imgs.filter(i=>i.getAttribute('alt')===null).length,
      imgEmptyAlt: imgs.filter(i=>i.getAttribute('alt')==='').length,
      lang: document.documentElement.lang,
    };
  });
  const dup = seen.get(s.canon);
  if(dup) issues.push(`DUP canonical ${s.canon} ← ${dup} & ${route}`);
  seen.set(s.canon, route);
  const probs=[];
  if(s.tlen<25||s.tlen>65) probs.push(`title ${s.tlen}ch`);
  if(s.desc<70||s.desc>180) probs.push(`desc ${s.desc}ch`);
  if(!s.canon) probs.push('NO canonical');
  if(/noindex/.test(s.ng)) probs.push('noindex');
  if(!s.og) probs.push('missing og');
  if(!s.tw) probs.push('no twitter');
  if(s.ld.length===0) probs.push('NO JSON-LD');
  if(s.ld.includes('INVALID_JSON')) probs.push('INVALID JSON-LD');
  if(s.imgNoAlt) probs.push(`${s.imgNoAlt} img w/o alt attr`);
  if(s.skip) probs.push('heading skip '+s.skip);
  if(s.lang!=='en') probs.push('lang='+s.lang);
  if(probs.length) console.log(`${route.padEnd(15)} ${probs.join(' | ')}\n    ld=${s.ld.join(',')}`);
  await p.close();
}
console.log('\n--- issues:'); issues.forEach(i=>console.log('  ',i));
await b.close();
