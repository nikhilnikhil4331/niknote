import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const OUT='.qa/v2'; fs.mkdirSync(OUT,{recursive:true});
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args:[...chromium.args,'--no-sandbox','--disable-dev-shm-usage'], headless:'shell' });
async function open(w,h,{theme='light',mobile=false}={}) {
  const page = await browser.newPage();
  await page.setViewport({width:w,height:h,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:2});
  await page.evaluateOnNewDocument((t)=>{ try{localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()}));localStorage.setItem('niknote.workspace.theme',t);}catch{} },theme);
  await page.goto('http://localhost:5173/home',{waitUntil:'networkidle2',timeout:90000});
  await new Promise(r=>setTimeout(r,6200));
  await page.evaluate(()=>{const p=(re)=>[...document.querySelectorAll('button,a,[role=button]')].find(el=>re.test(((el.textContent||'')+' '+(el.getAttribute('aria-label')||'')).trim()));(p(/^\s*not now\s*$/i)||p(/close pricing popup/i))?.click();});
  await new Promise(r=>setTimeout(r,800));
  return page;
}
const out={};
// collapsed sidebar (persisted preference)
{
  const page = await open(1440,900);
  await page.evaluate(()=>localStorage.setItem('niknote.desktop.sidebar', JSON.stringify(true)));
  await page.reload({waitUntil:'networkidle2'});
  await new Promise(r=>setTimeout(r,2500));
  await page.screenshot({path:`${OUT}/09-collapsed.png`});
  out.collapsed = await page.evaluate(()=>{
    const side=document.querySelector('.nd-sidebar');
    const items=[...document.querySelectorAll('.nd-nav-item')];
    return {
      width: side? Math.round(side.getBoundingClientRect().width):null,
      iconOnly: items.every(el=>el.classList.contains('is-icon')),
      tooltips: items.every(el=>Boolean(el.getAttribute('title'))),
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  await page.close();
}
// phone: the mobile shell must be untouched
{
  const page = await open(390,844,{mobile:true});
  await page.screenshot({path:`${OUT}/10-phone.png`});
  out.phone = await page.evaluate(()=>({
    desktopShell: Boolean(document.querySelector('.nik-desktop')),
    mobileShell: Boolean(document.querySelector('.nn-mobile')),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    h1: document.querySelector('h1')?.textContent?.trim().slice(0,60)??null,
  }));
  await page.close();
}
// tablet
{
  const page = await open(820,1180);
  await page.screenshot({path:`${OUT}/11-tablet.png`});
  out.tablet = await page.evaluate(()=>({
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    sidebar: Boolean(document.querySelector('.nd-sidebar')),
    railStacked: getComputedStyle(document.querySelector('.nk-rail')).gridTemplateColumns,
    qaCols: getComputedStyle(document.querySelector('.nk-qa')).gridTemplateColumns,
  }));
  await page.close();
}
// wide 1920 + ultrawide 2560
for (const w of [1920, 2560]) {
  const page = await open(w, 1080);
  await page.screenshot({path:`${OUT}/12-wide-${w}.png`});
  out[`wide${w}`] = await page.evaluate(()=>{
    const main=document.querySelector('.nk-dash');
    const r=main.getBoundingClientRect();
    return { maxWidth: Math.round(r.width), centered: Math.abs((r.left + r.right)/2 - window.innerWidth/2) < 2, overflowX: document.documentElement.scrollWidth-document.documentElement.clientWidth };
  });
  await page.close();
}
// 320px narrowest supported desktop-ish width
{
  const page = await open(320, 780, {mobile:true});
  await page.screenshot({path:`${OUT}/13-narrow-320.png`});
  out.narrow320 = await page.evaluate(()=>({
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    mobileShell: Boolean(document.querySelector('.nn-mobile')),
  }));
  await page.close();
}
fs.writeFileSync(`${OUT}/shell.json`, JSON.stringify(out,null,2));
await browser.close();
console.log(JSON.stringify(out,null,2));
