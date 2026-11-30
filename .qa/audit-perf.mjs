import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES=['/','/landing','/ai','/blog','/notebooks','/home','/pdf-editor','/upgrade'];
const rows=[];
for(const route of ROUTES){
  const p=await b.newPage(); await p.setViewport({width:1366,height:768});
  await p.evaluateOnNewDocument(()=>{
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.workspace.theme','light');
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
    window.__lcp=0; window.__cls=0; window.__shifts=[];
    new PerformanceObserver(l=>{for(const e of l.getEntries()){ if(e.startTime>0) window.__lcp=Math.max(window.__lcp,e.startTime);}}).observe({type:'largest-contentful-paint',buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries()){ if(!e.hadRecentInput){ window.__cls+=e.value; }}}).observe({type:'layout-shift',buffered:true});
  });
  const t0=Date.now();
  await p.goto('http://localhost:4173'+route,{waitUntil:'load',timeout:45000});
  await new Promise(r=>setTimeout(r,3000));
  const m=await p.evaluate(()=>{
    const nav=performance.getEntriesByType('navigation')[0]||{};
    const res=performance.getEntriesByType('resource');
    const js=res.filter(r=>/\.js(\?|$)/.test(r.name)).reduce((a,r)=>a+(r.transferSize||0),0);
    const css=res.filter(r=>/\.css(\?|$)/.test(r.name)).reduce((a,r)=>a+(r.transferSize||0),0);
    const fonts=res.filter(r=>/\.(woff2?|ttf|otf)(\?|$)/.test(r.name)).length;
    return {
      lcp: Math.round(window.__lcp), cls: +window.__cls.toFixed(4),
      fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),
      dcl: Math.round(nav.domContentLoadedEventEnd||0),
      jsKB: Math.round(js/1024), cssKB: Math.round(css/1024), fonts,
      reqs: res.length, transferKB: Math.round(res.reduce((a,r)=>a+(r.transferSize||0),0)/1024),
      tbtProxy: Math.round((nav.domContentLoadedEventEnd||0)-(nav.responseEnd||0)),
    };
  });
  m.route=route; m.wall=Date.now()-t0; rows.push(m);
  await p.close();
}
console.log('route        LCP   FCP   CLS    JS    CSS  reqs  totKB');
for(const r of rows){
  const lcpFlag=r.lcp>2500?' ⚠':''; const clsFlag=r.cls>0.1?' ⚠':'';
  console.log(`${r.route.padEnd(12)} ${String(r.lcp).padStart(4)}${lcpFlag} ${String(r.fcp).padStart(5)} ${r.cls.toFixed(3)}${clsFlag} ${String(r.jsKB).padStart(5)} ${String(r.cssKB).padStart(5)} ${String(r.reqs).padStart(5)} ${String(r.transferKB).padStart(6)}`);
}
await b.close();
