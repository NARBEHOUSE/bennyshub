'use strict';
// Navigation regression, not the full-library acceptance test. Serve an explicit
// current-source manifest subset to exercise real Hub iframes without a full download per
// retry. No game is opened until its library download has completed.
const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {createOfflineManifest}=require('./offline-manifest.cjs');
const root=path.resolve(__dirname,'..'),output=process.env.HUB_OFFLINE_REPORT_DIR||path.join(root,'artifacts/hub-offline-navigation');
const gameRoot=path.resolve(root,'../GAMES/benny-says');
const catalog={games:require('../apps/games/games.json').games.filter(g=>g.path==='/benny-says/')};
const publicFiles=new Map();
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
// Mirror the game publisher's list in memory. The ignored offline.json on disk
// can be stale and this test must not regenerate files in the sibling checkout.
async function gameManifest(){
 const paths=require('node:child_process').execFileSync('git',['ls-files','-z'],{cwd:gameRoot,encoding:'utf8',windowsHide:true}).split('\0');
 const assets=[];
 for(const name of paths.sort()){
  if(!/^(?:LICENSE|README\.md|[a-z0-9-]+\.(?:html|js|css|svg)|sounds\/[a-z0-9-]+\.wav)$/i.test(name))continue;
  const file=path.join(gameRoot,name);
  assert.equal(await fs.realpath(file),file);
  publicFiles.set('/benny-says/'+name,file);
  if(name==='sw.js')continue;
  const body=await fs.readFile(file);
  assets.push({url:name,revision:hash(body),bytes:body.length});
 }
 assert.ok(publicFiles.has('/benny-says/sw.js')&&publicFiles.has('/benny-says/index.html'));
 return {schema:1,version:hash(JSON.stringify(assets)),totalBytes:assets.reduce((n,a)=>n+a.bytes,0),assets};
}
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.wasm':'application/wasm','.mp3':'audio/mpeg','.wav':'audio/wav','.woff2':'font/woff2'};
const report={fixture:'Current Hub shell and catalogs, Keyboard, and Benny Says via its own game manifest and worker. Previous published v63 worker fixture verifies migration. Mobile viewport/user-agent in desktop Chrome; not physical Android or native installation UI.',checks:[],errors:[]};
let mode='online',base,browser,manifest,game,oldWorker,newWorker,legacy=true;
const hanging=new Set(),requests=new Map();
const server=http.createServer(async(req,res)=>{
 let pathname;
 try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}
 catch{res.writeHead(400);res.end('Bad request');return;}
 requests.set(pathname,(requests.get(pathname)||0)+1);
 if(mode==='fail'){req.socket.destroy();return;}
 if(mode==='hang'){hanging.add(res);res.on('close',()=>hanging.delete(res));return;}
 try{
  const key=pathname.endsWith('/')?pathname+'index.html':pathname;
  let body;
  if(key==='/bennyshub/offline-manifest.json')body=JSON.stringify(manifest);
  else if(key==='/bennyshub/service-worker.js')body=legacy?oldWorker:newWorker;
  else if(key==='/benny-says/offline.json')body=JSON.stringify(game);
  else if(key==='/bennyshub/apps/games/games.json')body=JSON.stringify(catalog);
  else if(publicFiles.has(key))body=await fs.readFile(publicFiles.get(key));
  else {res.writeHead(404);res.end('Not found');return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(key)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
 }catch{res.writeHead(404);res.end('Not found');}
});
const pass=message=>{report.checks.push(message);console.log('PASS '+message);};
async function frameSnapshot(page){return page.evaluate(()=>{const frame=document.querySelector('#app-iframe');return {src:frame.src,url:frame.contentWindow?.location.href,body:frame.contentDocument?.body?.innerText.slice(0,160),length:frame.contentDocument?.documentElement.outerHTML.length,status:document.querySelector('#offline-status').textContent};});}
async function launch(page,category,title,expected){
 if(await page.locator('#iframe-container.active').count())await page.locator('#iframe-back').click();
 await page.evaluate(()=>showScreen('home'));
 await page.locator('#screen-home [data-target="'+category+'"]').click();
 const card=page.locator('#'+category+'-grid .card-btn[data-title="'+title+'"]');
 const next=page.locator('#'+category+'-next');
 await page.locator('#'+category+'-grid .card-btn[data-title]').first().waitFor();
 for(let i=0;i<8&&!await card.count()&&await next.isEnabled();i++)await next.click();
 const start=Date.now();
 await card.click();
 await page.waitForFunction(expected=>{
  const frame=document.querySelector('#app-iframe');
  return frame.contentWindow?.location.href.includes(expected)&&frame.contentDocument?.readyState!=='loading'&&frame.contentDocument?.body?.innerHTML.length>100;
 },expected,{timeout:4000});
 if(category==='tools')await page.frameLocator('#app-iframe').locator('#keyboard .key').first().waitFor({state:'visible',timeout:4000});
 if(category==='games'){
  await page.frameLocator('#app-iframe').locator('#menu-choices button').first().waitFor({state:'visible',timeout:4000});
  assert.equal(await page.evaluate(()=>document.querySelector('#app-iframe').contentWindow.navigator.serviceWorker.controller?.scriptURL),new URL('/benny-says/sw.js',base).href);
 }
 assert.equal(await page.evaluate(()=>typeof document.querySelector('#app-iframe').contentWindow.NarbeSwitchInput?.hints),'function');
 const elapsed=Date.now()-start;
 const snap=await frameSnapshot(page);
 assert.ok(snap.length>500,'real app document rendered');
 if(category==='tools')assert.ok(await page.frameLocator('#app-iframe').locator('#keyboard .key').count(),'actual keyboard keys rendered');
 report.checks.push({network:mode,app:title,elapsed,...snap});
 console.log('PASS '+mode+' '+title+' iframe in '+elapsed+' ms');
}
(async()=>{
 await fs.mkdir(output,{recursive:true});
 newWorker=await fs.readFile(path.join(root,'service-worker.js'),'utf8');
 oldWorker=await fs.readFile(path.join(root,'tests/fixtures/offline-worker-v63.js'),'utf8');
 game=await gameManifest();
 manifest=await createOfflineManifest(root);
 for(const entry of manifest.assets){
  const name=decodeURIComponent(entry.url.slice(2));
  publicFiles.set('/bennyshub/'+name,path.join(root,name));
 }
 manifest.assets=manifest.assets.filter(e=>!e.url.startsWith('./apps/')||e.url.includes('/keyboard/')||e.url.endsWith('/games.json')||e.url.endsWith('/tools.json'));
 const catalogEntry=manifest.assets.find(e=>e.url.endsWith('/games.json'));
 catalogEntry.revision=hash(JSON.stringify(catalog));catalogEntry.bytes=Buffer.byteLength(JSON.stringify(catalog));
 manifest.totalBytes=manifest.assets.reduce((sum,e)=>sum+e.bytes,0);
 manifest.version=hash(JSON.stringify(manifest.assets));report.gameAssets=game.assets.length;
 report.assetCount=manifest.assets.length;report.bytes=manifest.totalBytes;
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 base='http://127.0.0.1:'+server.address().port+'/bennyshub/';
 browser=await chromium.launch({executablePath:process.env.HUB_BROWSER_PATH||chromium.executablePath(),headless:true,args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--proxy-server=http://127.0.0.1:9']});
 const context=await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'});
 context.setDefaultTimeout(15000);
 await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort('blockedbyclient'));
 const page=await context.newPage();
 page.on('pageerror',error=>report.errors.push(error.stack||error.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>navigator.serviceWorker.controller&&!document.querySelector('#offline-download').disabled);
 await page.locator('#modal-cancel').click();
 await page.locator('#hub-settings>summary').click();
 await page.locator('#offline-download').click();
 await page.waitForFunction(()=>document.querySelector('#offline-status').textContent.startsWith('Ready offline'),null,{timeout:120000});
 await page.locator('#hub-settings>summary').click();
 const gamePath='/benny-says/index.html',keyboardPath='/bennyshub/apps/tools/keyboard/index.html';
 const thumbnail='/bennyshub/images/games/bennysays.png';
 const previousRequests=requests.get(thumbnail);
 assert.ok(previousRequests&&!requests.has(gamePath),'v63 saves only Hub assets');
 const priorCacheCount=await page.evaluate(async()=> (await (await caches.open('benny-offline-library-v1')).keys()).length);
 pass('Downloaded fixture library under the previous published worker without opening any game');
 legacy=false;
 await page.evaluate(async()=>{
  const change=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Hub worker did not take over')),15000);
   navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});
  });
  const registration=await navigator.serviceWorker.getRegistration();
  await Promise.all([registration.update(),change]);
 });
 const currentCache=newWorker.match(/const CACHE='([^']+)'/)[1];
 assert.ok(await page.evaluate(cache=>caches.keys().then(keys=>keys.includes(cache)),currentCache));
 await page.waitForFunction(()=>window.BennyOfflineGames?.has('benny-says')&&document.querySelector('#offline-status').textContent.startsWith('Ready offline'),null,{timeout:25000});
 await page.evaluate(async()=>{
  const reg=await navigator.serviceWorker.getRegistration('/benny-says/');
  const worker=reg?.active||reg?.waiting||reg?.installing;
  if(!worker)throw Error('Game worker was not registered');
  if(worker.state!=='activated')await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Game worker did not activate')),15000);
   worker.addEventListener('statechange',()=>{
    if(worker.state==='activated'){clearTimeout(timer);resolve();}
    if(worker.state==='redundant'){clearTimeout(timer);reject(Error('Game worker failed'));}
   });
  });
 });
 const saved=await page.evaluate(async()=> (await (await caches.open('benny-offline-library-v1')).keys()).map(r=>new URL(r.url).pathname));
 assert.equal(saved.length,priorCacheCount+game.assets.length);
 assert.ok(saved.includes(gamePath)&&saved.includes(keyboardPath));
 assert.equal(requests.get(thumbnail),previousRequests,'worker reused downloaded library asset outside the shell');
 assert.equal(requests.get(gamePath),1,'new worker saved the game once');
 pass('Worker upgrade reused Hub files and downloaded Benny Says through its separate list without opening the game');
 mode='fail';await context.setOffline(true);
 await launch(page,'games','Benny Says','/benny-says/');
 await launch(page,'tools','Keyboard','/keyboard/');
 await page.locator('#iframe-back').click();
 // Keep navigator.onLine true: the network accepts a request but never replies.
 // This models the mobile Wi-Fi/cellular handoff missed by fast-failure tests.
 // A background manifest refresh takes up to three 5-second attempts plus
 // 1- and 4-second retry delays. Only the status wait below allows that
 // budget. Cached pages and frames must still open within four seconds.
 const readyTimeout=30000;
 mode='hang';await context.setOffline(false);
 await launch(page,'games','Benny Says','/benny-says/');
 await launch(page,'tools','Keyboard','/keyboard/');
 await page.locator('#iframe-back').click();
 await page.waitForFunction(()=>document.querySelector('#offline-status').textContent.startsWith('Ready offline'),null,{timeout:readyTimeout});
 pass('Saved readiness recovers while the manifest endpoint never replies');
 const cdp=await context.newCDPSession(page);await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');
 const reloadStart=Date.now();await page.reload({waitUntil:'domcontentloaded',timeout:4000});
 await page.waitForFunction(()=>appsData.games.length&&allTools.length,null,{timeout:4000});
 pass('Cached Hub shell and catalogs reload after worker termination with a stalled network in '+(Date.now()-reloadStart)+' ms');
 if(await page.locator('#modal-cancel').isVisible())await page.locator('#modal-cancel').click();
 await launch(page,'games','Benny Says','/benny-says/');
 await launch(page,'tools','Keyboard','/keyboard/');
 await page.waitForFunction(()=>document.querySelector('#offline-status').textContent.startsWith('Ready offline'),null,{timeout:readyTimeout});
 pass('Restarted worker serves actual game/tool iframes and reports saved readiness');
 await page.screenshot({path:path.join(output,'keyboard-offline-mobile.png')});
 assert.equal(requests.get(gamePath),1,'no game refetch for offline launches');
 assert.deepEqual(report.errors,[]);
 report.status='passed';await context.close();
})().catch(async error=>{
 report.status='failed';report.failure=error.stack;
 report.requests=Object.fromEntries([...requests].filter(([name])=>/worker|manifest|benny-says|keyboard\/index/.test(name)));
 const page=browser?.contexts()[0]?.pages()[0];
 if(page)report.lastPage=await page.evaluate(()=>({status:document.querySelector('#offline-status')?.textContent,body:document.body.innerText.slice(0,420),frame:document.querySelector('#app-iframe')?.src})).catch(()=>null);
 console.error(error);process.exitCode=1;
}).finally(async()=>{
 for(const response of hanging)response.destroy();
 await browser?.close();
 server.close();server.closeAllConnections();
 await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));
});
