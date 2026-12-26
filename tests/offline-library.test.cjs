'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8');
const SCOPE='https://example.test/bennyshub/',LIBRARY='benny-offline-library-v1';
const url=relative=>new URL(relative,SCOPE).href;
function manifestFor(files){
  const assets=Object.entries(files).map(([relative,body])=>({url:relative,revision:crypto.createHash('sha256').update(body).digest('hex'),bytes:Buffer.byteLength(body)}));
  return {schema:1,version:crypto.createHash('sha256').update(JSON.stringify(assets)).digest('hex'),totalBytes:assets.reduce((sum,item)=>sum+item.bytes,0),assets};
}
function harness(files,stores=new Map()){
  const events={},routes=new Map(),requests=[],messages=[];
  const h={offline:false,stall:false,stallUrls:new Set(),failUrls:new Set(),quotaUrls:new Set(),flaky:new Map(),events,stores,requests,messages,background:[],backgroundErrors:[]};
  const keyOf=value=>url(typeof value==='string'?value:value.url);
  const fetcher=async(input,options={})=>{
    const key=keyOf(input);requests.push(key);
    if(h.stall||h.stallUrls.has(key))return new Promise((resolve,reject)=>{
      const signal=options.signal||input.signal;
      const abort=()=>reject(new DOMException('Request timed out','AbortError'));
      if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
    });
    if(h.offline||h.failUrls.has(key))throw new TypeError('Network interrupted');
    // h.flaky: url -> {times, status}: fail that many more times with the status (or 'drop': a dropped request).
    const flaky=h.flaky.get(key);
    if(flaky?.times>0){flaky.times--;if(flaky.status==='drop')throw new TypeError('Network interrupted');return new Response('Busy',{status:flaky.status});}
    const route=routes.get(key);return route?route.clone():new Response('Public shell',{headers:{'Content-Type':'text/html'}});
  };
  const caches={
    async open(name){
      if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);
      return {
        async match(key){const response=store.get(keyOf(key))?.clone();if(name==='benny-offline-meta-v1'&&h.waitForMetaRead)await h.waitForMetaRead();return response;},
        async put(key,response){if(name===LIBRARY&&h.quotaUrls.has(keyOf(key)))throw new DOMException('Quota exceeded','QuotaExceededError');store.set(keyOf(key),response.clone());},
        async delete(key){return store.delete(keyOf(key));},
        async keys(){return [...store.keys()].map(key=>new Request(key));},
        async addAll(keys){for(const key of keys){const response=await fetcher(key);if(!response.ok)throw Error('Unavailable');store.set(keyOf(key),response.clone());}}
      };
    },
    async keys(){return [...stores.keys()];},async delete(name){return stores.delete(name);}
  };
  const client={url:SCOPE,postMessage:message=>messages.push(JSON.parse(JSON.stringify(message)))};
  // Keep network timeout behavior real without making tests wait production seconds.
  // Referenced (not unref'd): a download waiting out a retry delay must keep the test alive.
  // Three deadlines and two retry delays must fit the 250 ms test guard,
  // including Windows timer rounding. Production deadlines stay unchanged.
  const workerTimer=(callback,delay)=>setTimeout(callback,Math.min(delay,10));
  const context={URL,Request,Response,Headers,AbortController,Uint8Array,crypto:crypto.webcrypto,caches,fetch:fetcher,setTimeout:workerTimer,clearTimeout,
    self:{navigator:{storage:{estimate:()=>h.estimate?.()}},registration:{scope:SCOPE},addEventListener:(name,fn)=>{events[name]=fn;},clients:{matchAll:async()=>[client],claim:async()=>{}},skipWaiting:async()=>{}}};
  vm.runInNewContext(source,context);
  h.update=next=>{const manifest=manifestFor(next);routes.set(url('offline-manifest.json'),new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/json'}}));for(const [relative,body]of Object.entries(next))routes.set(url(relative),new Response(body,{headers:{'Content-Type':relative.endsWith('.html')?'text/html':'application/octet-stream'}}));return manifest;};
  h.update(files);
  // Games in their own repos: games.json names them, and each lists its files at /<repo>/offline.json.
  // Hub-only fixtures exercise zero external games with a valid embedded entry.
  // A truly empty catalog is an invalid release and has a separate regression.
  h.catalog={games:[{id:'local',path:'apps/games/FIXTURE/index.html'}]};
  h.setCatalog=()=>routes.set(url('./apps/games/games.json'),new Response(JSON.stringify(h.catalog),{headers:{'Content-Type':'application/json'}}));
  h.setCatalog();
  h.game=(repo,gameFiles,extra={})=>{
    const base=new URL('/'+repo+'/',SCOPE).href;
    h.catalog.games=h.catalog.games.filter(game=>game.path!=='/'+repo+'/').concat([{id:repo,title:repo,path:'/'+repo+'/',...extra}]);h.setCatalog();
    if(!gameFiles){routes.set(base+'offline.json',new Response('Not found',{status:404}));return null;}
    const manifest=extra.list||manifestFor(gameFiles);
    routes.set(base+'offline.json',new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/json'}}));
    for(const [relative,body]of Object.entries(gameFiles))routes.set(new URL(relative,base).href,new Response(body));
    return manifest;
  };
  h.respond=(relative,body,status=200)=>routes.set(url(relative),new Response(body,{status}));
  h.message=async(type,from=client)=>{let completion;events.message({data:{type},source:from,waitUntil:promise=>{completion=promise;}});await completion;};
  h.download=()=>h.message('HUB_DOWNLOAD_OFFLINE');
  h.get=async(relative,options={})=>{let response;events.fetch({request:new Request(url(relative),options),respondWith:promise=>{response=promise;},waitUntil:promise=>{h.background.push(Promise.resolve(promise).catch(error=>{h.backgroundErrors.push(error);}));}});return response===undefined?undefined:await response;};
  h.cached=async relative=>(await caches.open(LIBRARY)).match(url(relative));
  h.phase=()=>messages.at(-1)?.phase;
  h.count=relative=>requests.filter(request=>request===url(relative)).length;
  h.status=async()=>{await h.message('HUB_GET_OFFLINE_STATUS');return messages.at(-1);};
  return h;
}
test('install saves only the shell, then a full download makes unopened games work offline',async()=>{
  const files={'./index.html':'Hub','./apps/games/UNOPENED/index.html':'Game ready','./apps/games/UNOPENED/levels/one.json':'{"level":1}'};
  const h=harness(files);let installing;h.events.install({waitUntil:promise=>{installing=promise;}});await installing;
  assert.equal(h.count('./apps/games/UNOPENED/index.html'),0);
  assert.equal(await h.cached('./apps/games/UNOPENED/index.html'),undefined);
  await h.download();assert.equal(h.phase(),'ready');
  assert.equal(h.messages.at(-1).completed,3);assert.equal(h.messages.at(-1).completedBytes,manifestFor(files).totalBytes);
  h.offline=true;
  assert.equal(await (await h.get('./apps/games/UNOPENED/index.html')).text(),'Game ready');
  assert.equal(await (await h.get('./apps/games/UNOPENED/levels/one.json')).text(),'{"level":1}');
  assert.equal((await h.status()).phase,'ready');
});
test('an interrupted download resumes missing files without redownloading saved files',async()=>{
  const files=Object.fromEntries(Array.from({length:9},(_,i)=>['./apps/games/TEST/asset-'+i+'.json','Asset '+i]));
  const h=harness(files);h.failUrls.add(url('./apps/games/TEST/asset-1.json'));await h.download();
  assert.equal(h.phase(),'paused');assert.ok(h.messages.at(-1).completed>0);assert.ok(h.messages.at(-1).completed<9);
  const saved=[...h.stores.get(LIBRARY).keys()],counts=new Map(saved.map(key=>[key,h.count(key)]));
  h.failUrls.clear();await h.download();assert.equal(h.phase(),'ready');assert.equal(h.messages.at(-1).completed,9);
  for(const key of saved)assert.equal(h.count(key),counts.get(key),key+' was unnecessarily fetched again');
});
test('new revisions replace changed assets, reuse unchanged assets and prune only after success',async()=>{
  const first={'./apps/games/TEST/index.html':'Old','./shared/stable.js':'Same','./apps/games/TEST/retired.png':'Retired'};
  const h=harness(first);
  // A game the Hub still opens from its own folder keeps a retired file until the replacement download completes.
  h.catalog.games=[{id:'test',title:'Test',path:'apps/games/TEST/index.html'}];h.setCatalog();
  await h.download();
  h.update({'./apps/games/TEST/index.html':'New','./shared/stable.js':'Same','./apps/games/TEST/new.json':'New level'});
  h.failUrls.add(url('./apps/games/TEST/index.html'));await h.download();assert.equal(h.phase(),'paused');
  assert.equal(await (await h.cached('./apps/games/TEST/index.html')).text(),'Old');assert.ok(await h.cached('./apps/games/TEST/retired.png'));
  h.failUrls.clear();await h.download();assert.equal(h.phase(),'ready');
  assert.equal(await (await h.cached('./apps/games/TEST/index.html')).text(),'New');assert.equal(await h.cached('./apps/games/TEST/retired.png'),undefined);
  assert.equal(h.count('./shared/stable.js'),1);
});
test('directory aliases and cache-busting queries resolve to downloaded pages and assets',async()=>{
  const h=harness({'./apps/games/TEST/index.html':'Unvisited game','./apps/games/TEST/art.png':'Picture'});await h.download();h.offline=true;
  for(const route of ['./apps/games/TEST/','./apps/games/TEST','./apps/games/TEST/index.html?v=2'])assert.equal(await (await h.get(route)).text(),'Unvisited game',route);
  assert.equal(await (await h.get('./apps/games/TEST/art.png?v=abc')).text(),'Picture');
});
test('cached audio supports closed, open and suffix byte ranges and rejects invalid ranges',async()=>{
  const h=harness({'./apps/games/TEST/audio.ogg':'0123456789'});await h.download();h.offline=true;
  for(const [range,expected,contentRange]of [['bytes=2-5','2345','bytes 2-5/10'],['bytes=7-','789','bytes 7-9/10'],['bytes=-3','789','bytes 7-9/10'],['bytes=7-99','789','bytes 7-9/10']]){
    const response=await h.get('./apps/games/TEST/audio.ogg',{headers:{Range:range}});assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),contentRange);assert.equal(response.headers.get('Content-Length'),String(expected.length));assert.equal(await response.text(),expected);
  }
  for(const range of ['bytes=99-','bytes=5-2','bytes=-0','bytes=-','bytes=1-2,4-5'])assert.equal((await h.get('./apps/games/TEST/audio.ogg',{headers:{Range:range}})).status,416,range);
});
test('unlisted API/media responses, other origins and POST requests are never cached',async()=>{
  const h=harness({'./index.html':'Hub'});await h.download();
  h.respond('./api/private-feed','Personal data');h.respond('./uploads/private.mp3','Personal audio');
  assert.equal(await (await h.get('./api/private-feed')).text(),'Personal data');assert.equal(await (await h.get('./uploads/private.mp3')).text(),'Personal audio');
  assert.equal(await h.get('https://external.test/private.json'),undefined);assert.equal(await h.get('./index.html',{method:'POST'}),undefined);
  for(const store of h.stores.values())for(const key of store.keys())assert.ok(!key.includes('/api/')&&!key.includes('/uploads/'));
  h.offline=true;await assert.rejects(h.get('./api/private-feed'),/Network interrupted/);
});
test('quota failures preserve completed files and allow a successful retry',async()=>{
  const h=harness({'./apps/games/TEST/a.json':'A','./apps/games/TEST/b.json':'B'});h.quotaUrls.add(url('./apps/games/TEST/b.json'));await h.download();
  assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/not enough browser storage/);assert.match((await h.status()).error,/not enough browser storage/);assert.ok(await h.cached('./apps/games/TEST/a.json'));assert.equal(await h.cached('./apps/games/TEST/b.json'),undefined);
  h.quotaUrls.clear();await h.download();assert.equal(h.phase(),'ready');assert.equal(h.count('./apps/games/TEST/a.json'),1);
});
test('a mismatched download is not saved or reported ready and can be retried',async()=>{
  const h=harness({'./apps/games/TEST/index.html':'Expected'});h.respond('./apps/games/TEST/index.html','Changed during deployment');await h.download();
  assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/being updated/);assert.equal(await h.cached('./apps/games/TEST/index.html'),undefined);
  h.respond('./apps/games/TEST/index.html','Expected');await h.download();assert.equal(h.phase(),'ready');
});
test('duplicate download requests share one run and unrelated clients cannot trigger a download',async()=>{
  const h=harness({'./apps/games/TEST/index.html':'Game'});
  await h.message('HUB_DOWNLOAD_OFFLINE',{url:'https://external.test/',postMessage:()=>{}});assert.equal(h.requests.length,0);
  await Promise.all([h.download(),h.download()]);assert.equal(h.phase(),'ready');assert.equal(h.count('./offline-manifest.json'),1);assert.equal(h.count('./apps/games/TEST/index.html'),1);
});
test('a malformed manifest cannot download outside the Hub scope',async()=>{
  const h=harness({'./index.html':'Hub'}),bad=manifestFor({'https://external.test/private.json':'Bad'});
  h.respond('./offline-manifest.json',JSON.stringify(bad));await h.download();assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/Invalid offline/);assert.equal(h.count('https://external.test/private.json'),0);
});

test('a completed library survives worker restart and remains ready during an offline update attempt',async()=>{
  const files={'./index.html':'Hub','./apps/games/UNVISITED/index.html':'Game'};
  const first=harness(files);await first.download();
  const restarted=harness(files,first.stores);restarted.offline=true;
  assert.equal((await restarted.status()).phase,'ready');
  await restarted.download();assert.equal(restarted.phase(),'ready');assert.equal(restarted.messages.at(-1).completed,2);assert.equal(restarted.messages.at(-1).error,undefined);
  assert.equal(await (await restarted.get('./apps/games/UNVISITED/index.html')).text(),'Game');
  assert.equal(restarted.count('./apps/games/UNVISITED/index.html'),0,'downloaded games must not wait for any network request');
});

async function withoutNetworkWait(promise,label){
  let timer;
  try{return await Promise.race([promise,new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Error(label+' waited for an unresponsive network instead of the saved cache')),250);})]);}
  finally{clearTimeout(timer);}
}

test('saved game documents and subresources load even when the network never responds',async()=>{
  const page='./apps/games/UNVISITED/index.html',script='./apps/games/UNVISITED/game.js';
  const h=harness({[page]:'Saved game',[script]:'Saved script'});await h.download();
  const downloads=[h.count(page),h.count(script)];h.stall=true;
  assert.equal(await (await withoutNetworkWait(h.get(page),'Game navigation')).text(),'Saved game');
  assert.equal(await (await withoutNetworkWait(h.get(script+'?build=1'),'Game script')).text(),'Saved script');
  assert.deepEqual([h.count(page),h.count(script)],downloads,'the manifest updater owns game downloads; launches use their saved copies');
});

test('current shell cache outranks older full-library copies without waiting for revalidation',async()=>{
  const h=harness({'./index.html':'Old library Hub','./shared/platform.js':'Old library platform'});await h.download();
  h.respond('./index.html','Current shell Hub');h.respond('./shared/platform.js','Current shell platform');
  let installed;h.events.install({waitUntil:promise=>{installed=promise;}});await installed;
  h.stall=true;
  assert.equal(await (await withoutNetworkWait(h.get('./index.html'),'Hub navigation')).text(),'Current shell Hub');
  assert.equal(await (await withoutNetworkWait(h.get('./shared/platform.js'),'Shell script')).text(),'Current shell platform');
  await withoutNetworkWait(Promise.all(h.background),'Background shell refresh');
});

test('a stalled update check cannot hide an already complete library behind Checking forever',async()=>{
  const h=harness({'./index.html':'Hub','./apps/games/UNVISITED/index.html':'Game'});await h.download();
  h.stallUrls.add(url('./offline-manifest.json'));
  await withoutNetworkWait(h.download(),'Manifest update check');
  assert.equal(h.phase(),'ready');assert.equal(h.messages.at(-1).completed,2);assert.equal(h.messages.at(-1).error,undefined);
});

test('a manifest whose headers arrive but whose body stalls still restores offline readiness',async()=>{
  const h=harness({'./index.html':'Hub','./apps/games/UNVISITED/index.html':'Game'});await h.download();
  let body;
  const partialJSON=new ReadableStream({start(controller){body=controller;controller.enqueue(new TextEncoder().encode('{"schema":'));}});
  h.respond('./offline-manifest.json',partialJSON);
  try{
    await withoutNetworkWait(h.download(),'Manifest response body');
    assert.equal(h.phase(),'ready');assert.equal(h.messages.at(-1).completed,2);assert.equal(h.messages.at(-1).error,undefined);
  }finally{body.error(new Error('End stalled response fixture'));}
});

test('an old empty metadata read cannot replace the URL index after a download completes',async()=>{
  const page='./apps/games/UNVISITED/index.html',h=harness({[page]:'Saved game'});
  let entered,release;
  const started=new Promise(resolve=>{entered=resolve;}),lateRead=new Promise(resolve=>{release=resolve;});
  h.waitForMetaRead=async()=>{entered();await lateRead;};
  // A page asset starts before the first manifest exists, while the user begins
  // downloading. Its slow empty metadata lookup resumes after download completion.
  const earlierRequest=h.get('./shared/platform.js');await started;
  await h.download();assert.equal(h.phase(),'ready');
  release();await earlierRequest;h.waitForMetaRead=null;h.offline=true;
  assert.equal(await (await h.get(page)).text(),'Saved game');
});
// Games in their own repos (games.json "path": "/<repo>/"), saved from /<repo>/offline.json into the same library.
const gameURL=(repo,relative)=>new URL('/'+repo+'/'+relative,SCOPE).href;
test('a game in its own repo is saved from its offline list and named in the status',async()=>{
  const h=harness({'./index.html':'Hub'});
  h.game('magic-button',{'index.html':'Magic','js/game.js':'go()'});
  await h.download();assert.equal(h.phase(),'ready');
  assert.equal(h.messages.at(-1).completed,3);assert.deepEqual(h.messages.at(-1).games,['magic-button']);
  assert.equal(await (await h.cached(gameURL('magic-button','index.html'))).text(),'Magic');
  assert.equal(await (await h.cached(gameURL('magic-button','js/game.js'))).text(),'go()');
  assert.deepEqual((await h.status()).games,['magic-button']);
});
test('every catalog game must have a download list and start page, including on update',async()=>{
  const h=harness({'./index.html':'Hub'});
  h.game('saved',{'index.html':'Saved'});
  await h.download();assert.equal(h.phase(),'ready');
  h.game('missing',null);
  await h.download();assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/download list/);
  assert.ok(await h.cached(gameURL('saved','index.html')));
  h.game('missing',{'only.png':'picture'});
  await h.download();assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/start page/);
  h.game('missing',{'index.html':'Fixed'});await h.download();
  assert.equal(h.phase(),'ready');assert.equal(h.messages.at(-1).games.length,2);
});
test('size preview counts all games without saving files or marking them ready',async()=>{
  const h=harness({'./index.html':'Hub'});
  h.game('small',{'index.html':'One','image.webp':'12345'});
  await h.message('HUB_GET_OFFLINE_SIZE');assert.equal(h.messages.at(-1).totalBytes,11);
  assert.equal(h.count('/small/index.html'),0);assert.equal((await h.status()).phase,'idle');
});
test('a previous complete library cannot claim a new game it never saved',async()=>{
  const h=harness({'./index.html':'Hub'});
  await h.download();h.game('later',{'index.html':'Later'});
  let install;h.events.install({waitUntil:p=>{install=p;}});await install;
  h.offline=true;await h.download();assert.equal(h.phase(),'paused');
  assert.equal((await h.status()).phase,'paused');
});
test('a game list cannot reach outside its own repo or list its worker',async()=>{
  for(const url of ['../bennyshub/index.html','/other-game/index.html','sw.js','offline.json','index.html?v=1']){
    const h=harness({'./index.html':'Hub'});
    const list={schema:1,version:'x',totalBytes:1,assets:[{url,revision:'a'.repeat(64),bytes:1}]};
    h.game('bad-list',{'index.html':'x'},{list});
    await h.download();assert.equal(h.phase(),'paused',url);
    assert.equal(await h.cached('./index.html'),undefined,url);
  }
});
test('an empty or shortened catalog cannot replace metadata or delete a game still in the installed shell',async()=>{
  const h=harness({'./index.html':'Hub'});
  h.game('first',{'index.html':'First'});h.game('second',{'index.html':'Second'});
  let install;h.events.install({waitUntil:p=>{install=p;}});await install;
  await h.download();assert.equal(h.phase(),'ready');
  const meta=()=>h.stores.get('benny-offline-meta-v1').get(url('offline-manifest.json'));
  const previous=meta(),full=h.catalog.games;
  for(const games of [[],full.slice(0,-1)]){
    h.catalog.games=games;h.setCatalog();
    await h.download();assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/game[s]? list/);
    assert.equal(meta(),previous);
    assert.equal(await (await h.cached('/second/index.html')).text(),'Second');
  }
  h.catalog.games=full;h.setCatalog();await h.download();assert.equal(h.phase(),'ready');
  assert.equal(h.count('/second/index.html'),1);
});
test('a live games list from a different release is rejected before metadata or assets change',async()=>{
  const h=harness({'./index.html':'Hub'});
  h.game('first',{'index.html':'First'});h.game('second',{'index.html':'Second'});
  h.update({'./index.html':'Hub','./apps/games/games.json':JSON.stringify(h.catalog)});
  await h.download();assert.equal(h.phase(),'ready');
  const old=h.stores.get('benny-offline-meta-v1').get(url('offline-manifest.json'));
  h.catalog.games.pop();h.setCatalog();
  await h.download();assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/being updated/);
  assert.equal(h.stores.get('benny-offline-meta-v1').get(url('offline-manifest.json')),old);
  assert.ok(await h.cached('/second/index.html'));
});
test('storage preflight pauses before new assets and allows reuse, replacements and unavailable estimates',async()=>{
  const h=harness({'./index.html':'Hub'});await h.download();
  h.estimate=async()=>({usage:100,quota:100});
  await h.download();assert.equal(h.phase(),'ready');
  h.update({'./index.html':'New'});await h.download();assert.equal(h.phase(),'ready');
  h.game('added',{'index.html':'123456'});
  await h.download();assert.equal(h.phase(),'paused');assert.match(h.messages.at(-1).error,/not enough browser storage.*Resume/);
  assert.equal(h.count('/added/index.html'),0);
  assert.equal(await (await h.cached('./index.html')).text(),'New');
  h.estimate=async()=>({usage:94,quota:100});await h.download();assert.equal(h.phase(),'ready');
  assert.equal(h.count('/added/index.html'),1);
  h.estimate=async()=>{throw Error('no estimate');};h.game('another',{'index.html':'A'});
  await h.download();assert.equal(h.phase(),'ready');
});
test('a game taken out of the catalog has its saved files pruned after the next complete download',async()=>{
  const h=harness({'./index.html':'Hub'});
  h.game('retired',{'index.html':'Old game'});
  await h.download();assert.equal(h.phase(),'ready');assert.ok(await h.cached(gameURL('retired','index.html')));
  h.catalog.games=h.catalog.games.filter(g=>g.id!=='retired');h.setCatalog();
  await h.download();assert.equal(h.phase(),'ready');assert.deepEqual(h.messages.at(-1).games,[]);
  assert.equal(await h.cached(gameURL('retired','index.html')),undefined);
  assert.ok(await h.cached('./index.html'));
});
// GitHub Pages now and then answers one request in thousands with a brief error: retry before pausing.
test('a brief server error or dropped request is tried again, and the download still finishes',async()=>{
  const h=harness({'./index.html':'Hub','./shared/one.js':'one()'});
  h.game('busy-game',{'index.html':'Game','js/game.js':'go()'});
  h.flaky.set(url('offline-manifest.json'),{times:1,status:429});
  h.flaky.set(url('./shared/one.js'),{times:2,status:503});
  h.flaky.set(gameURL('busy-game','offline.json'),{times:1,status:502});
  h.flaky.set(gameURL('busy-game','js/game.js'),{times:1,status:'drop'});
  await h.download();assert.equal(h.phase(),'ready');
  assert.equal(h.count('./shared/one.js'),3);assert.equal(h.count(gameURL('busy-game','offline.json')),2);assert.equal(h.count(gameURL('busy-game','js/game.js')),2);
  assert.equal(await (await h.cached('./shared/one.js')).text(),'one()');
  assert.equal(await (await h.cached(gameURL('busy-game','js/game.js'))).text(),'go()');
});
test('a file that keeps failing pauses after three tries, and a missing file pauses at once',async()=>{
  let h=harness({'./index.html':'Hub','./shared/one.js':'one()'});
  h.flaky.set(url('./shared/one.js'),{times:99,status:503});
  await h.download();assert.equal(h.phase(),'paused');assert.equal(h.count('./shared/one.js'),3);
  h.flaky.clear();await h.download();assert.equal(h.phase(),'ready');
  h=harness({'./index.html':'Hub','./shared/one.js':'one()'});
  h.respond('./shared/one.js','Not found',404);
  await h.download();assert.equal(h.phase(),'paused');assert.equal(h.count('./shared/one.js'),1);
});
// Moving a game out of the Hub: its old copy can no longer be opened, so it is deleted before the new download.
test('a game that moved to its own repo has its old saved copy deleted before the new download',async()=>{
  const h=harness({'./index.html':'Hub','./apps/games/MOVED/index.html':'Old game','./apps/games/MOVED/big.bin':'Old data','./apps/games/STAYS/index.html':'Stays','./apps/games/STAYS/old.png':'Old picture'});
  h.catalog.games=[{id:'moved',title:'Moved',path:'apps/games/MOVED/index.html'},{id:'stays',title:'Stays',path:'apps/games/STAYS/index.html'}];h.setCatalog();
  await h.download();assert.equal(h.phase(),'ready');assert.ok(await h.cached('./apps/games/MOVED/big.bin'));
  // The new Hub: MOVED is now /moved/ (its old folder keeps only a forwarding page); STAYS drops a picture.
  h.update({'./index.html':'Hub','./apps/games/MOVED/index.html':'Forwarding','./apps/games/STAYS/index.html':'Stays'});
  h.catalog.games=[{id:'stays',title:'Stays',path:'apps/games/STAYS/index.html'}];h.game('moved',{'index.html':'New game','big.bin':'New data'});
  h.failUrls.add(gameURL('moved','big.bin'));
  await h.download();assert.equal(h.phase(),'paused');
  assert.equal(await h.cached('./apps/games/MOVED/big.bin'),undefined,'old copy deleted even though the download paused');
  assert.ok(await h.cached('./apps/games/STAYS/old.png'),'a game the Hub still opens keeps its old file until the download completes');
  h.failUrls.clear();await h.download();assert.equal(h.phase(),'ready');
  assert.equal(await (await h.cached(gameURL('moved','big.bin'))).text(),'New data');
  assert.equal(await (await h.cached('./apps/games/MOVED/index.html')).text(),'Forwarding');
  assert.equal(await h.cached('./apps/games/STAYS/old.png'),undefined);
});
