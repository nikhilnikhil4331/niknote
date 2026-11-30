import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const axe = fs.readFileSync('node_modules/axe-core/axe.min.js','utf8');
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const ROUTES=['/skills','/integrations','/marketplace','/workflows','/agents/plan'];
for (const theme of ['light','dark']) {
  for (const route of ROUTES) {
    const p=await b.newPage(); await p.setViewport({width:1440,height:1000});
    const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
    p.on('console',m=>{ if(m.type()==='error' && !/supabase|fonts\.googleapis|Failed to fetch|ERR_|net::/i.test(m.text())) errs.push('c:'+m.text().slice(0,110)); });
    await p.evaluateOnNewDocument((t)=>{
      localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
      localStorage.setItem('niknote.workspace.theme',t);
      localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
    }, theme);
    await p.goto('http://localhost:4173'+route,{waitUntil:'networkidle2',timeout:45000});
    await new Promise(r=>setTimeout(r,1600));
    const info=await p.evaluate(()=>({
      h1:[...document.querySelectorAll('h1')].map(h=>h.innerText.trim().slice(0,40)),
      text:document.body.innerText.replace(/\s+/g,' ').trim().length,
      ovf:document.documentElement.scrollWidth>window.innerWidth+2,
      unlabeled:[...document.querySelectorAll('button')].filter(x=>!x.innerText.trim()&&!x.getAttribute('aria-label')&&!x.title).length,
    }));
    await p.addScriptTag({content:axe});
    const v=await p.evaluate(async()=>{
      const r=await axe.run(document.body,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
      return r.violations.map(x=>({id:x.id,impact:x.impact,n:x.nodes.length,sel:x.nodes[0]?.target.join(' ')}));
    });
    const bad = v.length || info.h1.length!==1 || info.ovf || info.unlabeled || errs.length;
    console.log(`${theme.padEnd(5)} ${route.padEnd(14)} h1=${info.h1.length} txt=${String(info.text).padStart(4)} axe=${v.length} unlabeled=${info.unlabeled} errs=${errs.length}${bad?'  <<<':''}`);
    if (v.length) console.log('      violations:', JSON.stringify(v));
    if (errs.length) console.log('      errors:', errs.slice(0,2).join(' | '));
    if (info.ovf) console.log('      HORIZONTAL OVERFLOW');
    await p.close();
  }
}
await b.close();
