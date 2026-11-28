import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args:[...chromium.args,'--no-sandbox'], headless:'shell' });
const page = await browser.newPage();
await page.setViewport({width:1280,height:800});
await page.evaluateOnNewDocument(()=>{ try{localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()}));localStorage.setItem('niknote.workspace.theme','light');}catch{} });
await page.goto('http://localhost:5173/home',{waitUntil:'networkidle2',timeout:90000});
await new Promise(r=>setTimeout(r,6000));
await page.evaluate(()=>{const p=(re)=>[...document.querySelectorAll('button,a,[role=button]')].find(el=>re.test(((el.textContent||'')+' '+(el.getAttribute('aria-label')||'')).trim()));(p(/^\s*not now\s*$/i)||p(/close pricing popup/i))?.click();});
await new Promise(r=>setTimeout(r,700));
console.log(JSON.stringify(await page.evaluate(()=>{
  const qa = document.querySelector('.nk-qa');
  const cs = getComputedStyle(qa);
  const nav = document.querySelector('.nd-nav');
  const navRect = nav.getBoundingClientRect();
  const items=[...document.querySelectorAll('.nd-nav-item')];
  const trash = items.find(el=>/Trash/.test(el.textContent));
  const premium = document.querySelector('.nd-premium-row');
  return {
    qaCols: cs.gridTemplateColumns,
    qaWidth: qa.getBoundingClientRect().width,
    qaCount: qa.children.length,
    navScrollH: nav.scrollHeight, navClientH: nav.clientHeight,
    navOverflow: nav.scrollHeight - nav.clientHeight,
    navBottom: Math.round(navRect.bottom),
    trashBottom: trash? Math.round(trash.getBoundingClientRect().bottom):null,
    trashVisible: trash ? trash.getBoundingClientRect().bottom <= navRect.bottom + 1 : null,
    premiumTop: premium? Math.round(premium.getBoundingClientRect().top):null,
    viewportH: window.innerHeight,
  };
},null,2)));
await browser.close();
