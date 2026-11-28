import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import fs from 'node:fs';
const AXE = fs.readFileSync('/home/user/niknote/node_modules/axe-core/axe.min.js','utf8');
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args:[...chromium.args,'--no-sandbox'], headless:'shell' });
const page = await browser.newPage();
await page.setViewport({width:1440,height:900});
await page.evaluateOnNewDocument(()=>{ try{localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true,analytics:false,marketing:false,timestamp:new Date().toISOString()}));localStorage.setItem('niknote.workspace.theme','light');}catch{} });
await page.goto('http://localhost:4173/home',{waitUntil:'networkidle2',timeout:90000});
await new Promise(r=>setTimeout(r,6000));
await page.evaluate(()=>{const p=(re)=>[...document.querySelectorAll('button,a,[role=button]')].find(el=>re.test(((el.textContent||'')+' '+(el.getAttribute('aria-label')||'')).trim()));(p(/^\s*not now\s*$/i)||p(/close pricing popup/i))?.click();});
await new Promise(r=>setTimeout(r,800));
await page.addScriptTag({content:AXE});
const out = await page.evaluate(async ()=>{
  const res = await window.axe.run(document.querySelector('.nik-desktop'), { runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']} });
  const allTags = new Set(); res.passes.forEach(p=>p.tags.forEach(t=>allTags.add(t)));
  return {
    hasNavLabelRow: Boolean(document.querySelector('.nd-nav-label-row')),
    navAddParentClass: document.querySelector('.nd-nav-add')?.parentElement?.className,
    navAddSize: (()=>{const e=document.querySelector('.nd-nav-add'); if(!e) return null; const r=e.getBoundingClientRect(); return {w:r.width,h:r.height};})(),
    violations: res.violations.map(v=>({id:v.id, nodes:v.nodes.slice(0,3).map(n=>n.target.join(' '))})),
    ruleTagsSeen: [...allTags].filter(t=>/22|target|contrast/.test(t)),
  };
});
console.log(JSON.stringify(out,null,2));
await browser.close();
