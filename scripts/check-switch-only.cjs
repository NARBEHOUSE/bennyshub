#!/usr/bin/env node
'use strict';
// node scripts/check-switch-only.cjs [hub | game/tool IDs ...] [--standalone | --handoffs] [--sources]
// Add --nested to include the original version reached from Robot Pickleball.
// Use --standalone demo to test the developer guide demo with its own local Hub.
// Exercise the local checkouts at their published paths. No server, extension, accounts
// or external destinations are needed. Launch Chromium from a disposable directory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const args = process.argv.slice(2);
const offset = args.indexOf('--hub');
const root = offset < 0 ? path.resolve(__dirname, '..') : path.resolve(args.splice(offset, 2)[1]);
const { localFile, TYPES, GAMES } = require(path.join(root, 'scripts', 'serve-local.cjs'));
const origin = 'http://127.0.0.1:4173';
const home = origin + '/bennyshub/';
const selected = args.filter(arg => !arg.startsWith('--'));
const handoffs = args.includes('--handoffs') ? require('./check-switch-handoffs.cjs') : null;
if (handoffs) assert(!args.includes('--standalone'),'Handoff tests run inside the Hub');
const all = [{id:'hub', path:'index.html'}, ...['games','tools'].flatMap(group =>
  require(path.join(root, 'apps', group, group+'.json'))[group].map(app => ({...app,group})))];
if (args.includes('--nested') || selected.includes('pickleball-original')) {
  all.push({id:'pickleball-original',group:'games',path:'/robot-pickleball/original/index.html'});
}
const demo = selected.includes('demo') && path.resolve(root,'..','bennyshub-dev','demo');
if (demo) {
  assert(args.includes('--standalone'),'The developer demo runs outside the catalog');
  all.push({id:'demo',group:'guide',path:'/bennyshub-dev/demo/index.html'});
}
const entries = all.filter(app => (!selected.length || selected.includes(app.id)) &&
  (!handoffs || handoffs.ids.includes(app.id)));
if(handoffs && !selected.length) assert.equal(entries.length,handoffs.ids.length,'Missing handoff fixture');
for (const id of selected) assert(entries.some(app => app.id === id), 'Unknown catalog ID '+id);
const roots = [root,...all.filter(app => app.group === 'games').map(app => path.join(GAMES, app.path.split('/')[1]))]
  .map(folder => path.resolve(folder)+path.sep);
function fileFor(url) {
  if (demo && url.origin==='https://narbehouse.github.io' && url.pathname.startsWith('/bennyshub/')) {
    url=new URL(url.pathname,origin);
  }
  if (url.origin !== origin) return null;
  if (demo && url.pathname.startsWith('/bennyshub-dev/demo/')) {
    const filename=path.resolve(demo,decodeURIComponent(url.pathname.slice('/bennyshub-dev/demo/'.length)));
    if (!filename.startsWith(demo+path.sep) || !fs.existsSync(filename)) return null;
    const real=fs.realpathSync(filename);
    return real.startsWith(demo+path.sep) && fs.statSync(real).isFile() ? real : null;
  }
  const filename = localFile(decodeURIComponent(url.pathname));
  if (!filename) return null;
  const real = fs.realpathSync(filename);
  return roots.some(folder => real.startsWith(folder)) ? real : null;
}
function source(app) {
  const file = fileFor(new URL(app.path,home));
  assert(file, 'Missing checkout for '+app.id);
  const html = fs.readFileSync(file,'utf8').replace(/<!--[\s\S]*?-->/g,'');
  assert.match(html, /<html\b[^>]*\bdata-switch-only\b/i, app.id+' must opt in');
  const scripts = Array.from(html.matchAll(/<script\b[^>]*>/ig),m=>m[0]);
  for (const [n,script] of ['switch-input.js','switch-runtime.js'].entries()) {
    const tag = scripts[n] || '';
    assert(tag.includes('shared/'+script) && !/\b(?:defer|async)\b/i.test(tag),
      app.id+' must load '+script+' synchronously before app listeners');
  }
  assert(scripts.some(script=>script.includes('shared/scan-manager.js')),app.id+' must load the Hub Scan Manager');
  // Inspect the player entry point and its own scripts. Shared input routing,
  // touch keyboards and third-party rendering code may legitimately mention
  // key names. Separate editor pages are exercised at the warning boundary.
  const sources = new Map([[file,html]]);
  for(const script of scripts){
    const src=script.match(/\bsrc\s*=\s*["']([^"'?#]+)/i)?.[1];
    if(!src || /^(?:https?:)?\/\/|(?:^|\/)(?:libs?|vendor|shared)\/|(?:^|\/)(?:three|prediction-data)\.js$|\.min\.js$/i.test(src))continue;
    const target=fileFor(new URL(src,new URL(app.path,home)));
    assert(target,app.id+' missing script '+src);
    sources.set(target,fs.readFileSync(target,'utf8'));
  }
  const marker=[...sources.values()].some(code=>code.includes('data-switch-handoff'));
  if(marker && app.group) assert(require('./check-switch-handoffs.cjs').ids.includes(app.id),
    app.id+' requires a regression fixture for the external warning');
  for(const [name,code] of sources){
    const padOrNavigation=/\b(?:getGamepads|(?:on)?gamepad(?:connected|disconnected))\b|["'](?:ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Tab)["']/;
    const shortcut=/\.\s*(?:key|code)\s*[!=]==?\s*["'](?:[a-zA-Z0-9]|Key[A-Z]|Digit\d|F\d{1,2})["']|\.\s*(?:keyCode|which)\s*[!=]==?\s*(?:9|27|3[7-9]|40|[678]\d|90)\b/;
    const hit=code.match(padOrNavigation) || code.match(shortcut);
    if(hit) assert.fail(name+':'+code.slice(0,hit.index).split('\n').length+' parallel input '+hit[0]);
    if(/["']Escape["']/.test(code)) assert(marker || app.id==='hub',
      name+' may only use Escape to cancel a handoff');
  }
}

// Attach observers in the disposable test context only. Key action and selection
// handling always use the app's own scripts and its own Scan Manager.
function installProbe({ seed, companion, warnings }) {
  // The story chart runs in an opaque sandbox with no service worker access.
  // Playwright's built-in service worker blocker throws there on startup.
  if (self.origin==='null') return;
  if (navigator.serviceWorker) navigator.serviceWorker.register=async()=>{};
  // Let the real warning queue finish predictably even on Chromium builds
  // without a system voice. Speech content is asserted at the manager.
  if (warnings && window.speechSynthesis) {
    speechSynthesis.speak=utterance=>setTimeout(()=>{
      utterance.onstart?.(new Event('start'));
      utterance.onend?.(new Event('end'));
    },15);
  }
  if (seed && self === top) localStorage.setItem('narbe-scan-settings',JSON.stringify(seed));
  const p = window.switchProbe = {
    scans:[], before:[], after:[], selected:[], blocked:[], announcements:[], padCalls:0,
    states() {
      return this.scans.map(s=>s.getState()).filter(s=>!s.disposed&&!s.suspended)
        .map(s=>[s.index,s.id,s.depth,s.parked,s.braked]);
    }
  };
  for (const type of ['keydown','keyup']) addEventListener(type,e=>p.before.push(e.code),true);
  Object.defineProperty(navigator,'getGamepads',{value:()=>{p.padCalls++;return [];}});
  window.close=()=>p.blocked.push('close');
  window.open=()=>{p.blocked.push('window');return null;};
  for(const proto of [HTMLAnchorElement.prototype, HTMLInputElement.prototype]){
    const click=proto.click;
    proto.click=function(...args){
      if (this.type==='file' || this.hasAttribute('download')) {p.blocked.push('file');return;}
      return click.apply(this,args);
    };
  }
  // An inert Companion fixture opens the catalog tools but never invokes a native service.
  if(companion){
    const state={connected:true,version:'test',capabilities:['dayhub','streaming','journal','switch-input-v1']};
    window.BennyExtension={state,check:async()=>state,supports:key=>state.capabilities.includes(key),
      request:async action=>{
        if(action.startsWith('OPEN_'))p.blocked.push(action);
        if(action==='CALENDAR_WEEK')return {ok:true,events:[],totalCount:0};
        if(action==='STREAM_PROGRESS')return [];
        return {};
      }};
  }
}
function afterRouter() {
  for (const type of ['keydown','keyup']) addEventListener(type,e=>switchProbe.after.push(e.code),true);
}
function observeScans() {
  const create=NarbeChoiceScan.create;
  NarbeChoiceScan.create=(manager,options)=>{
    const scan=create(manager,{...options,onSelect(item,state){
      switchProbe.selected.push(state.id);
      return options.onSelect?.(item,state);
    }});
    switchProbe.scans.push(scan);
    return scan;
  };
}
function observeSpeech() {
  const speak=NarbeVoiceManager.speak;
  NarbeVoiceManager.speak=function(text,options){
    if (options?.force) switchProbe.announcements.push(String(text));
    return speak.call(this,text,options);
  };
}
const probes=new Map([['switch-runtime.js',afterRouter],['choice-scan.js',observeScans],['voice-manager.js',observeSpeech]]);
async function intercept(route) {
  const request=route.request(), url=new URL(request.url());
  if(!['GET','HEAD'].includes(request.method())) return route.abort();
  if(url.origin!==origin && !(demo && url.origin==='https://narbehouse.github.io')) return route.abort();
  const filename=fileFor(url);
  if (!filename) return route.fulfill({status:404,body:'Missing local fixture'});
  const observe=probes.get(path.basename(filename));
  if (observe && url.pathname.includes('/shared/')) {
    const script=await fs.promises.readFile(filename,'utf8');
    return route.fulfill({body:script+'\n;('+observe+')();',contentType:TYPES['.js']});
  }
  return route.fulfill({path:filename,contentType:TYPES[path.extname(filename).toLowerCase()] || 'application/octet-stream'});
}
const state = frame => frame.evaluate(()=>switchProbe.states());
const tap = async (page,key) => {await page.keyboard.press(key,{delay:25});await wait(100);};
async function deny(page, frame, keys=['Tab','Shift+Tab','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Escape','q','1','Backspace','Delete']) {
  const baseline=await state(frame);
  await frame.evaluate(()=>{
    switchProbe.focus=document.activeElement;
    switchProbe.before.length=switchProbe.after.length=0;
  });
  for(const key of keys) await page.keyboard.press(key);
  const probe=await frame.evaluate(()=>({
    same:switchProbe.focus===document.activeElement && document.hasFocus(),
    keys:switchProbe.before.filter(k=>!k.startsWith('Shift')),
    leaked:switchProbe.after.filter(k=>!k.startsWith('Shift'))
  }));
  assert(probe.same,'Unexpected native focus change');
  assert.equal(probe.keys.length,2*keys.length,'Lost key events '+JSON.stringify(probe.keys));
  assert.deepEqual(probe.leaked,[],'Unassigned key reached application '+JSON.stringify(probe.leaked));
  assert.deepEqual(await state(frame),baseline,'A key changed the active switch choice');
}
async function remap(frame, arrowPair = false) {
  await frame.evaluate(arrowPair=>{
    const prefs=JSON.parse(localStorage.getItem('narbe-scan-settings')||'{}');
    const switchBindings={version:1,scan:{type:'key',code:arrowPair?'ArrowDown':'KeyJ'},select:{type:'key',code:arrowPair?'ArrowRight':'KeyK'}};
    localStorage.setItem('narbe-scan-settings',JSON.stringify({...prefs,autoScan:false,parking:'off',
      inputSensitivityIndex:0,scanSpeedIndex:0,switchBindings}));
    NarbeScanManager.reload();
  },arrowPair);
  await frame.waitForFunction(arrows=>NarbeSwitchInput.label('scan')===(arrows?'Down arrow':'J') &&
    NarbeSwitchInput.label('select')===(arrows?'Right arrow':'K'),arrowPair);
  await wait(150);
}
async function launcher(page) {
  const enterMenu=async name=>{
    await page.evaluate(name=>{showScreen(name);},name);
    await page.waitForFunction(name=>currentScreen===name && !isTransitioning && (hubMenuOwnsScan()||settingsOwnsScan()),name);
  };
  const active=()=>page.evaluate(()=>(settingsOwnsScan()?settingsScanner:hubMenuScanner).getState().id);
  await deny(page,page,['Tab','Shift+Tab','ArrowRight']);
  await tap(page,'Space');
  assert.equal(await active(),'modal-one-switch');
  await tap(page,'Space');
  assert.equal(await active(),'modal-cancel');
  await tap(page,'Enter');
  await page.waitForFunction(()=>hubMenuOwnsScan()&&menuContext()==='home');
  await deny(page,page);
  await tap(page,'Space');
  assert.equal(await active(),'nav:tools');
  await deny(page,page);await tap(page,'Enter');
  await page.waitForFunction(()=>currentScreen==='tools'&&hubMenuOwnsScan());
  for(const name of ['tools','games']){
    if(name!=='tools')await enterMenu(name);
    await deny(page,page);await tap(page,'Space');await deny(page,page);
    await page.evaluate(()=>NarbeScanManager.updateSettings({rowScanning:true}));
    await page.waitForFunction(()=>!!hubRows);
    for(let i=0;i<6 && await active()!=='row:1';i++)await tap(page,'Space');
    assert.equal(await active(),'row:1',name+' row');
    await tap(page,'Enter');await deny(page,page);
    for(let i=0;i<20 && await active()!=='narbe:row-back';i++)await tap(page,'Space');
    assert.equal(await active(),'narbe:row-back',name+' row Back');
    await tap(page,'Enter');assert.equal(await active(),'row:1');
    await page.evaluate(()=>NarbeScanManager.updateSettings({rowScanning:false}));
  }
  await enterMenu('genre-filter');await deny(page,page);
  await enterMenu('settings');await deny(page,page);
  const sections=await page.evaluate(()=>Array.from(settingsSections.querySelectorAll('button:not([hidden])'),b=>b.id));
  assert(sections.includes('settings-switches')&&sections.includes('settings-code'));
  for(const id of sections){
    await page.locator('#'+id).click();
    await page.waitForFunction(id=>settingsSection?.id===id,id);
    await deny(page,page);await tap(page,'Space');
    assert.equal(await active(),'settings-back');
    await deny(page,page);
    if(id==='settings-switches'){
      await page.locator('#change-scan-button').click();
      await deny(page,page,['Tab','Shift+Tab']);
      await page.locator('#switch-cancel').click();
      await page.locator('#settings-back').click();
    }else await tap(page,'Enter');
    await page.waitForFunction(()=>!settingsSection);
    assert.equal(await active(),id);
  }
  await enterMenu('home');
  for (const method of ['Cancel','Escape','Confirm']) {
    await page.locator('#hub-exit').click();
    await deny(page,page,['Tab','Shift+Tab','ArrowRight']);
    assert.equal(await active(),'exit-cancel');
    assert(await page.evaluate(()=>switchProbe.announcements.includes(document.getElementById('exit-modal-text').textContent)));
    if(method==='Confirm')await tap(page,'Space');
    await tap(page,method==='Escape'?'Escape':'Enter');
    if(method==='Confirm'){
      await page.waitForFunction(()=>document.getElementById('exit-confirm').hidden);
      await page.locator('#exit-cancel').click();
    }
    await page.waitForFunction(()=>!exitConfirmOpen());
    assert.deepEqual(await page.evaluate(()=>switchProbe.blocked),method==='Confirm'?['close']:[]);
  }
  await enterMenu('settings');await page.locator('#settings-switches').click();
  for(const [role,arrow] of [['scan','Down'],['select','Right']]){
    await page.locator('#change-'+role+'-button').click();
    await wait(350);await tap(page,'Arrow'+arrow);await wait(300);await tap(page,'Arrow'+arrow);
    await page.waitForFunction(()=>document.getElementById('switch-dialog').hidden,null,{timeout:4500});
    assert.equal(await page.evaluate(r=>NarbeSwitchInput.label(r),role),arrow+' arrow');
  }
  await enterMenu('home');await page.evaluate(()=>NarbeScanManager.reload());await wait(220);
  await deny(page,page,['Tab','Shift+Tab','Space','Enter','ArrowLeft','ArrowUp']);
  await tap(page,'ArrowDown');assert.equal(await active(),'nav:tools');await tap(page,'ArrowRight');
  await page.waitForFunction(()=>currentScreen==='tools'&&hubMenuOwnsScan());
  await enterMenu('home');await page.evaluate(()=>NarbeScanManager.previewAutoScan(true));
  await page.waitForFunction(()=>hubMenuScanner.getState().id==='nav:tools');await tap(page,'ArrowRight');
  await page.waitForFunction(()=>currentScreen==='tools'&&hubMenuOwnsScan());
  await page.evaluate(()=>NarbeScanManager.previewAutoScan(false));await enterMenu('home');
  await remap(page);await deny(page,page,['Tab','Shift+Tab','Space','Enter','ArrowDown','ArrowRight']);
  await tap(page,'j');assert.equal(await active(),'nav:tools');await tap(page,'k');
  await page.waitForFunction(()=>currentScreen==='tools'&&hubMenuOwnsScan());
  await enterMenu('home');
  await page.evaluate(()=>NarbeScanManager.previewAutoScan(true));
  await page.waitForFunction(()=>hubMenuScanner.getState().id==='nav:tools');
  await tap(page,'k');
  await page.waitForFunction(()=>currentScreen==='tools'&&hubMenuOwnsScan());
}
async function appChecks(page,app) {
  let frame;
  if (args.includes('--standalone')) {
    frame=page.mainFrame();
  } else {
    await page.locator('#modal-cancel').click();
    await page.waitForFunction(()=>hubMenuOwnsScan() && menuContext()==='home');
    await page.evaluate(({path,title})=>{showIframe(path,title);},app);
    const target=new URL(app.path,home).pathname;
    await page.waitForFunction(target=>appIframe.contentWindow?.location.pathname===target,target);
    frame=await (await page.locator('#app-iframe').elementHandle()).contentFrame();
  }
  if (app.id==='narbeholidaylightstour')await frame.waitForFunction(()=>window.__hlt?.().mode==='menu');
  await frame.waitForFunction(()=>window.NarbeScanManager?.isInputReady() && switchProbe.states().length>0 && document.hasFocus());
  if (args.includes('--standalone')) {
    // Standalone Exit navigates to the Hub. Keep this document alive until
    // its own selection probe has verified the exact action and count.
    await page.route(url=>url.origin===origin && ['/bennyshub/','/bennyshub/index.html'].includes(url.pathname),
      route=>route.request().isNavigationRequest()?route.fulfill({status:204}):route.fallback());
  }
  await wait(550);
  await deny(page,frame);
  if (handoffs) return handoffs.check({page,frame,app,deny});
  await tap(page,'Space');
  const first=await state(frame);
  assert(first.some(([i])=>i>=0),'Step did not highlight a choice '+JSON.stringify(first));
  await remap(frame,true);
  await deny(page,frame,['Space','Enter','Tab','Shift+Tab','ArrowUp','ArrowLeft']);
  await tap(page,'ArrowDown');
  const step=await state(frame);
  assert.notDeepEqual(step,first,'Remapped scan did not move');
  if (step.every(([i])=>i<0)){
    // Single-row tools offer a blank after their only scan stop.
    await tap(page,'ArrowDown');assert.deepEqual(await state(frame),first);await tap(page,'ArrowDown');
  }
  await frame.evaluate(()=>NarbeScanManager.previewAutoScan(true));
  await frame.waitForFunction(step=>switchProbe.states().some(([i])=>i>=0)&&
    JSON.stringify(switchProbe.states())!==JSON.stringify(step),step);
  const target=(await state(frame)).find(([i])=>i>=0)[1];
  // Keep the selected game's own probe, even if Exit installs a blank frame
  // or the app opens a nested, non-interactive media frame.
  await frame.evaluate(()=>{if(self!==top) top.switchProbe.child=switchProbe;});
  await tap(page,'ArrowRight');
  const result=await page.evaluate(()=>{
    const p=switchProbe.child||switchProbe;
    return {selected:p.selected,pads:p.padCalls,blocked:p.blocked};
  });
  assert.deepEqual(result.selected,[target],'Select once in Auto Scan '+JSON.stringify(result));
  assert.equal(result.pads,0,'Gamepad polling');
  assert.deepEqual(result.blocked,[],'Unexpected external action');
}
async function check(browser, app) {
  const context=await browser.newContext({viewport:{width:1280,height:720},acceptDownloads:false});
  const errors=[];
  try{
    await context.route('**/*',intercept);
    await context.routeWebSocket('**/*',socket=>socket.close());
    await context.addInitScript(installProbe,{companion:app.group==='tools',warnings:!!handoffs,
      seed:app.group?{autoScan:false,parking:'off',scanSpeedIndex:0,inputSensitivityIndex:0,waitForSpeech:false}:null});
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',dialog=>dialog.dismiss());
    await page.goto(args.includes('--standalone')?new URL(app.path,home).href:home,{waitUntil:'domcontentloaded'});
    if (!app.group || !args.includes('--standalone')) {
      await page.waitForFunction(()=>typeof hubMenusReady!=='undefined' && hubMenusReady && hubMenuOwnsScan());
    }
    if(app.group)await appChecks(page,app);
    else await launcher(page);
    assert.deepEqual(errors,[],'Page errors '+JSON.stringify(errors.slice(0,3)));
  } catch(error) {
    if(errors.length) console.error('Page errors',errors.slice(0,3));
    throw error;
  } finally {await context.close();}
}
(async()=>{
  const failures=[];
  for (const app of entries){
    try{source(app);}catch(error){failures.push(app.id);console.error('FAIL source',app.id,error.message);}
  }
  if(!args.includes('--sources')){
    const {chromium}=require('@playwright/test');
    const cwd=process.cwd(), temp=fs.mkdtempSync(path.join(os.tmpdir(),'hub-switch-only-'));
    let browser;
    try{
      process.chdir(temp);
      const executablePath=process.env.HUB_BROWSER_PATH||chromium.executablePath();
      assert(path.isAbsolute(executablePath),'Use an absolute Chromium path');
      browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath,args:['--mute-audio']});
      for (const app of entries){
        try {await check(browser,app);console.log('PASS',app.id);}
        catch(error){failures.push(app.id);console.error('FAIL browser',app.id,error.stack.split('\n').slice(0,6).join('\n'));}
      }
    } finally {
      try {await browser?.close();}
      finally {process.chdir(cwd);fs.rmSync(temp,{recursive:true,force:true});}
    }
  }
  if (failures.length)throw Error('Review '+[...new Set(failures)].join(', '));
  console.log('PASS',entries.length,'entries',args.includes('--sources')?'source checks':handoffs?'handoffs':args.includes('--standalone')?'standalone':'Hub menus and frames');
})().catch(error=>{console.error(error);process.exitCode=1;});
