import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args:[...chromium.args,'--no-sandbox'], headless:'shell' });
const page = await browser.newPage();
await page.setViewport({width:1440,height:900,deviceScaleFactor:2});
await page.evaluateOnNewDocument(()=>{ try{localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()}));localStorage.setItem('niknote.workspace.theme','light');}catch{} });
await page.goto('http://localhost:5173/home',{waitUntil:'networkidle2',timeout:90000});
await new Promise(r=>setTimeout(r,4500));
const qa = await page.$('.nk-qa');
await qa.screenshot({path:'.qa/v2/14-quick-actions.png'});
console.log(JSON.stringify(await page.evaluate(()=>{
  const tiles=[...document.querySelectorAll('.nk-qa-tile')];
  return tiles.map(t=>{
    const l=t.querySelector('.nk-qa-label'), sEl=t.querySelector('.nk-qa-sub');
    return {label:l?.textContent, labelTrunc: l? l.scrollWidth>l.clientWidth+1:null, sub:sEl?.textContent, subTrunc: sEl? sEl.scrollWidth>sEl.clientWidth+1:null, w:Math.round(t.getBoundingClientRect().width)};
  });
}),null,2));
await browser.close();
