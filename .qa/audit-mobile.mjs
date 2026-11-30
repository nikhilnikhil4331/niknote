import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES=['/','/home','/notebooks','/habit','/money','/tasks','/calendar','/focus','/ai','/upgrade','/settings','/documents','/blog','/privacy'];
for(const route of ROUTES){
  const p=await b.newPage();
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3});
  await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  await p.evaluateOnNewDocument(()=>{
    sessionStorage.setItem('niknote:pricing-popup:session','1');
    localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
    localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
  });
  await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,1200));
  const m=await p.evaluate(()=>{
    const vw=window.innerWidth;
    const overflowing=[...document.querySelectorAll('*')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width>0 && (r.right>vw+2||r.left<-2) && getComputedStyle(el).position!=='fixed' && getComputedStyle(el).overflow!=='hidden';
    }).slice(0,3).map(el=>el.tagName+'.'+el.className.toString().split(' ').slice(0,2).join('.'));
    const small=[...document.querySelectorAll('button,a[href],input,select,textarea')].filter(el=>{
      const r=el.getBoundingClientRect();
      if(r.width===0||r.height===0) return false;
      const cs=getComputedStyle(el);
      if(cs.position==='fixed'||el.closest('[aria-hidden="true"]')) return false;
      return (r.height<24||r.width<24);
    }).length;
    return {scrollW:document.documentElement.scrollWidth, vw, overflow:overflowing, small, textLen:document.body.innerText.length};
  });
  const horiz=m.scrollW>m.vw+2;
  const flag=horiz||m.overflow.length||m.small>6;
  console.log(`${route.padEnd(12)} scrollW=${m.scrollW}/${m.vw}${horiz?' HSCROLL!':''} tinyTargets=${m.small}${m.overflow.length?' overflow:'+m.overflow.join(','):''}${flag?'  <<<':''}`);
  await p.close();
}
await b.close();
