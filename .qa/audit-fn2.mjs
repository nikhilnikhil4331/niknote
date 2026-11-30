import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/tmp/chromium/chromium', args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'], headless:'shell' });
const p = await b.newPage(); await p.setViewport({width:1440,height:1000});
const logs=[]; p.on('pageerror',e=>logs.push('PAGEERR '+String(e).slice(0,150)));
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('niknote_cookie_consent',JSON.stringify({essential:true}));
  localStorage.setItem('niknote.offline.guest.v1',JSON.stringify({id:'g',aud:'authenticated',role:'authenticated',email:'',app_metadata:{provider:'local_guest'},user_metadata:{full_name:'Guest',is_guest:true,is_local_guest:true},is_anonymous:true}));
});

// ---- 1. Integrations: invalid token shape should not enable Connect
await p.goto('http://localhost:4173/integrations',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1200));
const before = await p.evaluate(()=>{
  const btn=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Connect');
  return {exists:!!btn, disabled:btn?.disabled};
});
await p.evaluate(()=>{
  const input=document.querySelector('input[type=password]');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  setter.call(input,'not-a-valid-token');
  input.dispatchEvent(new Event('input',{bubbles:true}));
});
await new Promise(r=>setTimeout(r,400));
const afterBad = await p.evaluate(()=>{
  const btn=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Connect');
  return {disabled:btn?.disabled, hint:/does not look like a GitHub token/.test(document.body.innerText)};
});
await p.evaluate(()=>{
  const input=document.querySelector('input[type=password]');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  setter.call(input,'github_pat_'+'A'.repeat(30));
  input.dispatchEvent(new Event('input',{bubbles:true}));
});
await new Promise(r=>setTimeout(r,400));
const afterGood = await p.evaluate(()=>{
  const btn=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Connect');
  return {disabled:btn?.disabled};
});
console.log('integrations: Connect exists=',before.exists,' disabled(empty)=',before.disabled,' disabled(bad)=',afterBad.disabled,' badHint=',afterBad.hint,' enabled(valid shape)=',!afterGood.disabled);

// ---- 2. Skills: run with the real gateway in sandbox -> must surface an error, never fake output
await p.goto('http://localhost:4173/skills',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1200));
const skillCount = await p.evaluate(()=>[...document.querySelectorAll('aside button')].filter(b=>b.querySelector('span')).length);
await p.evaluate(()=>{
  const ta=document.querySelector('textarea');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
  setter.call(ta,'Chlorophyll absorbs light. Water splits into oxygen and hydrogen.');
  ta.dispatchEvent(new Event('input',{bubbles:true}));
});
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Run skill'))?.click());
await new Promise(r=>setTimeout(r,9000));
const runState = await p.evaluate(()=>{
  const text=document.body.innerText;
  return {
    running:/Running…/.test(text),
    hasOutput: !!document.querySelector('pre'),
    errorShown: /could not|failed|error|offline|not available/i.test(text),
    outputLen: document.querySelector('pre')?.innerText.length ?? 0,
  };
});
console.log('skills: listed=',skillCount,' running=',runState.running,' outputRendered=',runState.hasOutput,' outputLen=',runState.outputLen,' errorPath=',runState.errorShown);

// ---- 3. Workflow builder: validation gates Run, and adding a blocked node is impossible
await p.goto('http://localhost:4173/workflows',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1200));
const wf = await p.evaluate(()=>{
  const runBtn=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Run');
  const blocks=[...document.querySelectorAll('aside button')].filter(b=>b.disabled).map(b=>b.innerText.split('\n')[0]);
  const errs=[...document.querySelectorAll('li')].map(li=>li.innerText).filter(t=>/Start node|End node|Not connected/.test(t));
  return {runDisabled:runBtn?.disabled, blockedPalette:blocks, validationShown:errs.length>0, nodeCount:document.querySelectorAll('[aria-label$="node"]').length};
});
console.log('workflow: nodesRendered=',wf.nodeCount,' runDisabled=',wf.runDisabled,' blockedPalette=',JSON.stringify(wf.blockedPalette),' validationShown=',wf.validationShown);

// ---- 4. Marketplace: coming-soon entries must not offer Open
await p.goto('http://localhost:4173/marketplace',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1000));
const mk = await p.evaluate(()=>{
  const cards=[...document.querySelectorAll('li.nd-card')];
  const coming=cards.filter(c=>/Coming soon/.test(c.innerText));
  return {
    total:cards.length,
    comingSoon:coming.length,
    comingWithOpen: coming.filter(c=>[...c.querySelectorAll('button')].some(b=>b.innerText.trim()==='Open')).length,
    comingWithReason: coming.filter(c=>/Needs|Restricted|Browsers|blocked/i.test(c.innerText)).length,
    available: cards.filter(c=>/Available/.test(c.innerText)).length,
  };
});
console.log('marketplace: cards=',mk.total,' available=',mk.available,' comingSoon=',mk.comingSoon,' comingWithOpenButton=',mk.comingWithOpen,' comingWithReason=',mk.comingWithReason);

// ---- 5. Plan page: preview builds a plan without any network call
await p.goto('http://localhost:4173/agents/plan',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1000));
await p.evaluate(()=>{
  const ta=document.querySelector('textarea');
  const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
  setter.call(ta,'make notes then a quiz on photosynthesis');
  ta.dispatchEvent(new Event('input',{bubbles:true}));
});
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Preview plan'))?.click());
await new Promise(r=>setTimeout(r,700));
const plan = await p.evaluate(()=>{
  const text=document.body.innerText;
  return {steps:[...document.querySelectorAll('ol li')].length, matched:/rule matched/.test(text), desc:/2-step plan/.test(text)};
});
console.log('plan: renderedSteps=',plan.steps,' matchedRule=',plan.matched,' describesTwoSteps=',plan.desc);

console.log('\npageerrors:', logs.length ? logs.slice(0,3) : 'none');
await b.close();
