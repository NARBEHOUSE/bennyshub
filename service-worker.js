const CACHE='benny-web-experiment-v91';
const SHELL=['./','./index.html','./apps/tools/tools.json','./apps/games/games.json','./shared/usage-analytics.js','./shared/extension-client.js','./shared/tool-gate.js','./shared/web-data.js','./shared/web-tool.css','./shared/web-tool-ui.js','./shared/scan-manager.js','./shared/voice-manager.js','./shared/ios-audio-fix.js','./extension-setup.html','./setup.js','./data-settings.html','./data-settings.js','./pwa.js','./manifest.webmanifest','./images/BeaminBenny.png','./images/narbefoundation.png','./images/pwa-192.png','./images/pwa-512.png','./images/favicon-16.png','./images/favicon-32.png','./images/apple-touch-icon.png',...['dayhub','journal','streaming'].map(x=>'./images/tools/'+x+'.png'),...['dayhub/index.html','dayhub/app.js','dayhub/style.css','dayhub/day-services.js','journal/index.html','journal/app.js','journal/style.css','journal/predictions.js','journal/questions.json','streaming/index.html','streaming/app.js','streaming/style.css','streaming/web-streaming.js','streaming/keyboard_integration.js','streaming/predictions.js','streaming/editor.html','streaming/editor.js','streaming/editor-files.js','streaming/metadata-config.js','streaming/tmdb-logo.svg','streaming/data.json','streaming/episodes.json'].map(x=>'./apps/tools/'+x)];
SHELL.push('./companion-setup.css','./companion-privacy.html','./apps/tools/journal/journal-look.css','./apps/tools/journal/calendar-view.js',...['index.html','style.css','app.js','predictions.js','web_keyboard_predictions.json'].map(x=>'./apps/tools/keyboard/'+x));
SHELL.push(...['playback-links.js','library-merge.js','quick-add.js','quick-add.css','collections/index.json',...['netflix','disney','hulu','prime','tubi','youtube'].map(s=>'collections/'+s+'-starter.json')].map(x=>'./apps/tools/streaming/'+x));
SHELL.push(...['services.js', 'episode-editor.js', 'episode-editor.css', 'logos/netflix-com.ico', 'logos/disneyplus-com.ico', 'logos/hulu-com.png', 'logos/primevideo-com.ico', 'logos/hbomax-com.ico', 'logos/paramountplus-com.ico', 'logos/pluto-tv.ico', 'logos/plex-tv.png', 'logos/youtube-com.ico', 'logos/tv-apple-com.png', 'logos/peacocktv-com.ico', 'logos/tubitv-com.png', 'logos/crunchyroll-com.png', 'logos/therokuchannel-roku-com.ico'].map(x=>'./apps/tools/streaming/'+x));
SHELL.push(...['platform.js','graphics-quality.js','scan-settings.js','choice-scan.js','choice-scan-adapter.js','scan-status-badge.js','scan-status-badge.css'].map(x=>'./shared/'+x));
SHELL.push('./shared/journal-storage.js','./shared/app-storage.js','./shared/data-backup.js');
SHELL.push('./shared/byok-client.js','./images/tools/rtc-lite.png',...['index.html','app.js','core.js','providers.js','web-config.js','dictionary.js','api-server.js','speech.js','whisper-worker.js'].map(x=>'./apps/tools/rtc-lite/'+x));
// Cache local inference runtimes only when requested, not during Hub installation.
const RTC_RUNTIME=['transformers.js','ort-wasm.wasm','ort-wasm-simd.wasm','ort-wasm-threaded.wasm','ort-wasm-simd-threaded.wasm'].map(x=>'./apps/tools/rtc-lite/vendor/'+x);
SHELL.push(...['communication-channel.js','communication-speech.js','communication-settings.js','communication-voices.js','communication-pocket-worker.js','hub-toggle-cycle.js','communication-worker.js','communication-fast-worker.js','communication-companion.js'].map(x=>'./shared/'+x));
const SPEAKER_RUNTIME=['kokoro.web.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'].map(x=>'./shared/communication-vendor/'+x);
const FAST_SPEAKER_RUNTIME=['piper.js','piper_phonemize.wasm','piper_phonemize.data','ort.wasm.min.js','ort-wasm-simd.wasm'].map(x=>'./shared/communication-fast-vendor/'+x);
SPEAKER_RUNTIME.push('./shared/communication-pocket.js','./shared/communication-vendor/sentencepiece.js',...['a2','a5','b2','b4'].map(x=>'./shared/communication-voices/'+x+'.bin'));
SHELL.push('./shared/hub-library.js');
SHELL.push(...['switch-input','switch-runtime','switch-settings','settings-code','settings-code-panel',
  'hub-rows','aim-pause','shot','choose-lane','sports-menu'].map(name=>'./shared/'+name+'.js'));
// The small shell installs quickly. The complete library is requested on PWA
// installation/launch or explicitly from the Hub's offline controls.
const LIBRARY='benny-offline-library-v1', META='benny-offline-meta-v1';
const MANIFEST_URL=new URL('./offline-manifest.json',self.registration.scope).href;
const REVISION_HEADER='X-Benny-Revision';
const NETWORK_TIMEOUT_MS=5000;
const allowed=new Set([...SHELL,...RTC_RUNTIME,...SPEAKER_RUNTIME,...FAST_SPEAKER_RUNTIME].map(p=>new URL(p,self.registration.scope).href));
let manifestPromise=null, downloading=null, progress=null, urlSet=null, urlSetManifest=null;

function fetchWithTimeout(request,options={},consume=response=>response){
  const controller=new AbortController();let timer;
  const deadline=new Promise((resolve,reject)=>{
    timer=setTimeout(()=>{
      controller.abort();
      const error=new Error('The connection is not responding.');error.name='AbortError';reject(error);
    },NETWORK_TIMEOUT_MS);
  });
  return Promise.race([fetch(request,{...options,signal:controller.signal}).then(consume),deadline]).finally(()=>clearTimeout(timer));
}
// The library is thousands of files from GitHub Pages, which now and then answers one request with a brief server
// error or drops it. Try each list and file up to three times before pausing the download. A missing (404) or
// changed file, or a device that knows it is offline, pauses at once.
const RETRY_DELAYS_MS=[1000,4000];
function unavailable(message,response){
  const error=Error(message);error.temporary=response.status>=500||response.status===429;return error;
}
async function retrying(task){
  for(let attempt=0;;attempt++){
    try{return await task();}catch(error){
      const temporary=error?.temporary===true||['TypeError','AbortError'].includes(error?.name);
      if(!temporary||attempt>=RETRY_DELAYS_MS.length||self.navigator?.onLine===false)throw error;
      await new Promise(resolve=>setTimeout(resolve,RETRY_DELAYS_MS[attempt]));
    }
  }
}

// Games in their own repos (games.json "path": "/<repo>/") list their files in /<repo>/offline.json. Their files
// join the same library: a browser keeps saved files per site, so each game's own worker (/<repo>/sw.js, which
// imports shared/game-offline-sw.js and which the Hub page registers) can answer from it.
const GAMES_URL=new URL('./apps/games/games.json',self.registration.scope).href;
const REPO=/^[a-z0-9][a-z0-9-]{0,99}$/;
const gameBase=repo=>new URL('/'+repo+'/',self.registration.scope).href;
function validateManifest(value,base){
  if(value?.schema!==1||!Array.isArray(value.assets)||!value.assets.length||!value.version)throw Error('The offline library list is unavailable.');
  // With base: one game's own list, its addresses relative to /<repo>/. Without: the Hub's list, or the combined
  // list saved after a download, whose `games` names the repos it may hold files for.
  const games=base?[]:value.games??[];
  if(!Array.isArray(games)||games.some(repo=>typeof repo!=='string'||!REPO.test(repo)||gameBase(repo)===self.registration.scope))throw Error('Invalid offline game list.');
  const prefixes=base?[base]:[self.registration.scope,...games.map(gameBase)];
  const seen=new Set();
  for(const item of value.assets){
    const url=new URL(item.url,base||self.registration.scope);
    const prefix=prefixes.find(start=>url.href.startsWith(start));
    // A game's worker and list are never library files (the browser and the downloader fetch them fresh).
    const outside=!prefix||(prefix!==self.registration.scope&&/^(?:sw\.js|offline\.json)$/.test(url.href.slice(prefix.length)));
    if(outside||url.search||url.hash||url.href===MANIFEST_URL||url.pathname.endsWith('/service-worker.js')||seen.has(url.href)||!/^[a-f0-9]{64}$/.test(item.revision)||!Number.isSafeInteger(item.bytes)||item.bytes<0)throw Error('Invalid offline library list.');
    seen.add(url.href);
  }
  if(!Number.isSafeInteger(value.totalBytes)||value.totalBytes!==value.assets.reduce((sum,item)=>sum+item.bytes,0))throw Error('Invalid offline library size.');
  return value;
}
async function revisionOf(body){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body)),x=>x.toString(16).padStart(2,'0')).join('');
}
async function gameManifests(hub){
  const entry=hub.assets.find(item=>new URL(item.url,self.registration.scope).href===GAMES_URL);
  const catalog=await retrying(()=>fetchWithTimeout(GAMES_URL,{cache:'no-store'},async response=>{
    if(!response.ok)throw unavailable('The games list could not be downloaded.',response);
    // A mixed release must not use a truncated or out-of-date list to prune the library.
    const body=await response.arrayBuffer();
    if(entry&&await revisionOf(body)!==entry.revision)throw Error("The games list is being updated. Please retry shortly.");
    return new Response(body).json();
  }));
  if(!Array.isArray(catalog?.games)||!catalog.games.length||catalog.games.some(game=>typeof game?.path!=='string'||
    (game.path.startsWith('/')? !/^\/[a-z0-9][a-z0-9-]{0,99}\/$/.test(game.path) : !game.path.startsWith('apps/games/'))))
    throw Error('The games list is incomplete. Please try again.');
  const repos=[...new Set(catalog.games
    .map(game=>/^\/([a-z0-9][a-z0-9-]{0,99})\//.exec(game.path)?.[1]).filter(repo=>repo&&gameBase(repo)!==self.registration.scope))];
  const lists=await Promise.all(repos.map(repo=>retrying(()=>fetchWithTimeout(gameBase(repo)+'offline.json',{cache:'no-store'},async response=>{
    if(!response.ok)throw unavailable('A game is missing its download list. Please try again later.',response);
    const list=validateManifest(await response.json(),gameBase(repo));
    if(!list.assets.some(item=>new URL(item.url,gameBase(repo)).href===gameBase(repo)+'index.html'))
      throw Error('A game is missing its start page. Please try again later.');
    return {repo,version:list.version,totalBytes:list.totalBytes,assets:list.assets.map(item=>({...item,url:new URL(item.url,gameBase(repo)).href}))};
  }))));
  // Game folders the Hub still opens from inside itself (a relative catalog path, "apps/games/<FOLDER>/...").
  const scope=self.registration.scope;
  const hubFolders=[...new Set((catalog?.games||[]).filter(game=>typeof game.path==='string'&&!game.path.startsWith('/')).map(game=>{
    try{const href=new URL(game.path,scope).href;return href.startsWith(scope)?/^apps\/games\/([^/]+)\//.exec(href.slice(scope.length))?.[1]:null;}catch{return null;}
  }).filter(Boolean))];
  return {lists,hubFolders};
}
// A game the catalog no longer opens, from a Hub folder or from its own repo (it moved, or was retired), can't be
// reached from this Hub. Its saved files are deleted before the download starts, so moving games never needs room for
// two copies. Every other file that left the list is removed only after a complete download, as before.
async function dropUnreachableGames(cache,manifest){
  const scope=self.registration.scope,keep=new Set(manifest.assets.map(item=>new URL(item.url,scope).href));
  const folders=new Set(manifest.hubGames||[]),repos=(manifest.games||[]).map(gameBase);
  for(const key of await cache.keys()){
    if(keep.has(key.url))continue;
    const folder=key.url.startsWith(scope)?/^apps\/games\/([^/]+)\//.exec(key.url.slice(scope.length))?.[1]:null;
    const unreachable=folder?!folders.has(folder):!key.url.startsWith(scope)&&!repos.some(base=>key.url.startsWith(base));
    if(unreachable)await cache.delete(key);
  }
}
async function storedManifest(){
  if(!manifestPromise)manifestPromise=(async()=>{
    const response=await (await caches.open(META)).match(MANIFEST_URL);
    return response?validateManifest(await response.json()):null;
  })().catch(()=>null);
  return manifestPromise;
}
// A size preview reads the inventories only. It must never replace a saved download.
let pendingPreview;
function previewManifest(){
  if(!pendingPreview)pendingPreview=readManifest().finally(()=>{pendingPreview=null;});
  return pendingPreview;
}
async function readManifest(){
  const hub=await retrying(()=>fetchWithTimeout(MANIFEST_URL,{cache:'no-store'},async response=>{
    if(!response.ok)throw unavailable('The offline library list could not be downloaded.',response);
    return validateManifest(await response.json());
  }));
  const {lists:games,hubFolders}=await gameManifests(hub);
  // One list for the whole library, so inventory, progress and pruning work as before.
  const value=validateManifest({
    schema:1,
    version:[hub.version,...games.map(game=>game.repo+':'+game.version)].join(' '),
    totalBytes:hub.totalBytes+games.reduce((sum,game)=>sum+game.totalBytes,0),
    assets:[...hub.assets,...games.flatMap(game=>game.assets)],
    games:games.map(game=>game.repo),
    hubGames:hubFolders
  });
  return value;
}
async function latestManifest(){
  const value=await previewManifest();
  const saved=await inventory(value);
  await checkStorage(saved.newBytes);
  // Keep the previous metadata and all reachable games until this snapshot
  // covers the installed catalog. Check again after downloading before final cleanup.
  if(!await coversCatalog(value))throw Error('The game list has changed. Reopen the Hub to finish the download.');
  await (await caches.open(META)).put(MANIFEST_URL,new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}}));
  manifestPromise=Promise.resolve(value);libraryGames=value.games;
  urlSet=null;urlSetManifest=null;
  return {manifest:value,saved};
}
// Each status names the games whose files the library holds, so the Hub page can register their workers. Kept in
// memory and set whenever a list is loaded: a status must never wait on a (possibly slow) storage read.
let libraryGames=[];
async function notify(status){
  progress=status;
  const games=libraryGames;
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
    if(client.url.startsWith(self.registration.scope))client.postMessage({type:'HUB_OFFLINE_STATUS',...status,games});
  }
}
async function inventory(manifest){
  const cache=await caches.open(LIBRARY),pending=[];
  let completed=0,completedBytes=0,newBytes=0;
  // Limit concurrent Cache reads on phones. Keep the download order stable.
  for(let start=0;start<manifest.assets.length;start+=16){
    const batch=manifest.assets.slice(start,start+16);
    const hits=await Promise.all(batch.map(async entry=>{
      const response=await cache.match(new URL(entry.url,self.registration.scope).href);
      return response?response.headers.get(REVISION_HEADER)===entry.revision:null;
    }));
    batch.forEach((entry,i)=>{
      if(hits[i]){completed++;completedBytes+=entry.bytes;}
      else {pending.push(entry);if(hits[i]===null)newBytes+=entry.bytes;}
    });
  }
  return {cache,pending,completed,completedBytes,newBytes};
}
// Count only absent files. Unchanged files need no download and an in-place
// update can reuse existing space. The actual cache write remains authoritative.
async function checkStorage(bytes){
  const storage=self.navigator?.storage;
  if(!bytes||!storage?.estimate)return;
  let estimate,timer;
  try{
    estimate=await Promise.race([storage.estimate(),new Promise(resolve=>{timer=setTimeout(resolve,1500);})]);
  }catch{return;}finally{clearTimeout(timer);}
  const {quota,usage}=estimate||{};
  if(!Number.isFinite(quota)||!Number.isFinite(usage)||quota<=0||usage<0)return;
  const shortage=bytes-Math.max(0,quota-usage);
  if(shortage>0)throw Error('There is not enough browser storage. Free at least '+Math.ceil(shortage/1e6)+' MB, then choose Resume download.');
}
// A pre-upgrade download can be intact but lack a game in the current shell.
async function coversCatalog(manifest){
  const cached=await (await caches.open(CACHE)).match(GAMES_URL);
  if(!cached)return true;
  const catalog=await cached.json().catch(()=>null);
  return Array.isArray(catalog?.games)&&catalog.games.length>0&&catalog.games.every(game=>
    typeof game?.path==='string'&&(game.path.startsWith('/')
      ? manifest.games?.includes(game.path.split('/')[1])
      : manifest.hubGames?.includes(/^apps\/games\/([^/]+)\//.exec(game.path)?.[1])));
}
async function reportStatus(client){
  let state=progress;
  if(!downloading){
    const manifest=await storedManifest();
    if(manifest){
      libraryGames=manifest.games||[];
      const saved=await inventory(manifest);
      const complete=!saved.pending.length&&await coversCatalog(manifest);
      state={phase:complete?'ready':'paused',completed:saved.completed,total:manifest.assets.length,completedBytes:saved.completedBytes,totalBytes:manifest.totalBytes};
      if(saved.pending.length&&progress?.error)state.error=progress.error;
    }else state={phase:'idle',completed:0,total:0};
  }
  client?.postMessage({type:'HUB_OFFLINE_STATUS',...(downloading?progress:state),games:libraryGames});
}
async function saveAsset(cache,entry){
  const url=new URL(entry.url,self.registration.scope).href;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),45000);
  try{
    const response=await fetch(url,{cache:'no-store',signal:abort.signal});
    if(!response.ok||response.status!==200)throw unavailable('A library file could not be downloaded.',response);
    const body=await response.arrayBuffer();
    const digest=await revisionOf(body);
    if(digest!==entry.revision)throw Error('The library is being updated. Please retry shortly.');
    const headers=new Headers(response.headers);
    headers.set(REVISION_HEADER,entry.revision);
    // The body is decoded by fetch; remove transport-only length/encoding.
    headers.delete('Content-Encoding');headers.delete('Content-Length');
    await cache.put(url,new Response(body,{status:200,headers}));
  }finally{clearTimeout(timer);}
}
function downloadLibrary(){
  if(downloading)return downloading;
  downloading=(async()=>{
    let state={phase:'checking',completed:0,total:0,completedBytes:0,totalBytes:0};
    await notify(state);
    try{
      let manifest,saved;
      try{({manifest,saved}=await latestManifest());}catch(error){
        // A fully downloaded installation stays Ready when launched offline.
        const previous=await storedManifest();
        if(previous){
          libraryGames=previous.games||[];
          const saved=await inventory(previous);
          state={...state,completed:saved.completed,total:previous.assets.length,completedBytes:saved.completedBytes,totalBytes:previous.totalBytes};
          const disconnected=self.navigator?.onLine===false||['TypeError','AbortError'].includes(error.name);
          if(disconnected&&!saved.pending.length&&await coversCatalog(previous)){
            await notify({...state,phase:'ready'});return;
          }
        }
        throw error;
      }
      await dropUnreachableGames(saved.cache,manifest);
      state={phase:'downloading',completed:saved.completed,total:manifest.assets.length,completedBytes:saved.completedBytes,totalBytes:manifest.totalBytes};
      await notify({...state});
      let cursor=0,failure=null,lastNotice=0;
      await Promise.all(Array.from({length:4},async()=>{
        while(!failure&&cursor<saved.pending.length){
          const entry=saved.pending[cursor++];
          try{await retrying(()=>saveAsset(saved.cache,entry));}catch(error){failure=error;break;}
          state.completed++;state.completedBytes+=entry.bytes;
          if(Date.now()-lastNotice>350){lastNotice=Date.now();await notify({...state});}
        }
      }));
      if(failure)throw failure;
      if(!await coversCatalog(manifest))throw Error('The game list has changed. Reopen the Hub to finish the download.');
      // Prune removed public assets only after the replacement library is complete.
      const current=new Set(manifest.assets.map(item=>new URL(item.url,self.registration.scope).href));
      for(const key of await saved.cache.keys())if(!current.has(key.url))await saved.cache.delete(key);
      await notify({...state,phase:'ready'});
    }catch(error){
      await notify({...state,phase:'paused',error:error.name==='QuotaExceededError'?'There is not enough browser storage. Free some space, then retry.':['TypeError','AbortError'].includes(error.name)?'Download interrupted. Connect to the internet and retry.':error.message||'Download interrupted. Connect to the internet and retry.'});
    }
  })().finally(()=>{downloading=null;});
  return downloading;
}

self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('benny-web-experiment-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('message',e=>{
  if(!e.source?.url?.startsWith(self.registration.scope))return;
  if(e.data?.type==='HUB_DOWNLOAD_OFFLINE')e.waitUntil(downloadLibrary());
  if(e.data?.type==='HUB_GET_OFFLINE_STATUS')e.waitUntil(reportStatus(e.source));
  if(e.data?.type==='HUB_GET_OFFLINE_SIZE')e.waitUntil(previewManifest().then(
    ({totalBytes})=>e.source.postMessage({type:'HUB_OFFLINE_SIZE',totalBytes}),
    ()=>e.source.postMessage({type:'HUB_OFFLINE_SIZE',totalBytes:0})
  ));
});

async function partialResponse(request,response){
  const range=request.headers.get('range');
  if(!range)return response;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match)return new Response(null,{status:416});
  const body=await response.arrayBuffer(),size=body.byteLength;
  let start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  let end=match[1]?(match[2]?Math.min(Number(match[2]),size-1):size-1):size-1;
  if((!match[1]&&!match[2])||start>=size||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  const headers=new Headers(response.headers);
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+size);
  headers.set('Content-Length',String(end-start+1));headers.set('Accept-Ranges','bytes');
  return new Response(body.slice(start,end+1),{status:206,headers});
}
async function staticURL(request){
  const url=new URL(request.url);
  if(!url.href.startsWith(self.registration.scope))return null;
  url.search='';url.hash='';
  const manifest=await storedManifest();
  // An earlier cache lookup may finish after a download publishes a new list.
  // Never let that stale/empty lookup hide the newer library's URLs.
  if(!urlSet||urlSetManifest!==manifest){
    urlSet=new Set(manifest?.assets.map(item=>new URL(item.url,self.registration.scope).href)||[]);
    urlSetManifest=manifest;
  }
  const urls=urlSet;
  let key=url.href;
  if(!allowed.has(key)&&!urls.has(key)){
    key=new URL(url.pathname.endsWith('/')?'index.html':url.pathname.split('/').pop()+'/index.html',url).href;
  }
  return allowed.has(key)||urls.has(key)?{key,library:urls.has(key)}:null;
}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  const background=[];
  const response=(async()=>{
    const asset=await staticURL(e.request);
    // Never store API/feed/user media responses or unlisted URLs.
    if(!asset)return fetch(e.request);
    const shellAsset=allowed.has(asset.key);
    const shell=await caches.open(CACHE),library=await caches.open(LIBRARY);
    // A newly installed shell outranks an older full-library copy of that file.
    // Downloaded games/tools never wait for a mobile connection to fail first.
    const saved=shellAsset
      ? await shell.match(asset.key)||await library.match(asset.key)
      : await library.match(asset.key)||await shell.match(asset.key);
    async function network(){
      const fetched=await fetchWithTimeout(e.request);
      if(fetched.ok&&fetched.status===200&&shellAsset){
        await shell.put(asset.key,fetched.clone()).catch(()=>{});
      }
      return fetched;
    }
    if(saved){
      // Shell updates can refresh in the background; the manifest downloader
      // owns revision-checked updates to the complete game/tool library.
      if(shellAsset)background.push(network().catch(()=>{}));
      return partialResponse(e.request,saved);
    }
    try{
      return await network();
    }catch{
      return new Response('This file is not saved offline yet. Return to the Hub while connected and finish the offline download.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    }
  })();
  e.respondWith(response);
  // Register lifetime extension synchronously; refreshing must not delay the frame.
  e.waitUntil(response.catch(()=>{}).then(()=>Promise.all(background)));
});
