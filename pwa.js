/* The Hub installs a small shell. Only installation or a deliberate download
   requests the full library. An ordinary visit can preview its size. */
(()=>{
  'use strict';
  const byId=id=>document.getElementById(id);
  const button=byId('offline-download'),installButton=byId('pwa-install');
  const panel=byId('offline-settings'),drawer=byId('hub-settings');
  const status=byId('offline-status'),summary=byId('offline-summary');
  const bar=byId('offline-progress'),help=byId('pwa-install-help'),size=byId('offline-size');
  if(!button||!status)return;
  const preference='bennyHubOfflineRequested';
  // An earlier installed shell may load this script before its markup updates.
  const intro=byId('offline-intro');
  const sw=navigator.serviceWorker;
  const offlineGames=window.BennyOfflineGames=new Set();
  const pending=new Map();
  let installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  let registration,promptEvent,started=false,previewing=false,sequence=0,lastBucket=-1;
  function requested(){try{return localStorage.getItem(preference)==='true';}catch{return false;}}
  function remember(){try{localStorage.setItem(preference,'true');}catch{}}
  function worker(){return sw?.controller||registration?.active;}
  function describeInstall(){
    installButton.hidden=installed||!promptEvent;
    help.hidden=!installButton.hidden;
    const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)||
      (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    help.textContent=installed?'Benny’s Hub is installed.':appleMobile?
      'To install, tap Share, then Add to Home Screen. Open the app to start downloading.':
      'To install, choose Install app or Add to Home Screen in your browser menu.';
    if(intro)intro.hidden=installed||panel.dataset.phase==='ready';
  }
  function showSize(bytes){
    if(!bytes||!size)return;
    size.textContent='Full download · '+(bytes>=1e9?(bytes/1e9).toFixed(2)+' GB':Math.ceil(bytes/1e6)+' MB');
    size.hidden=false;
  }
  function previewSize(){
    if(drawer.open&&size?.hidden&&!previewing&&!started&&worker()&&navigator.onLine!==false){
      previewing=true;
      worker().postMessage({type:'HUB_GET_OFFLINE_SIZE'});
    }
  }
  function render(state){
    const {phase,totalBytes,completedBytes}=state;
    const busy=['checking','downloading','finishing'].includes(phase);
    button.disabled=busy||!worker();
    button.textContent=phase==='ready'?'Check for updates':phase==='paused'?'Resume download':
      phase==='downloading'?'Downloading…':busy?'Checking…':'Download for offline play';
    bar.hidden=!busy;
    if(totalBytes){bar.max=totalBytes;bar.value=completedBytes||0;showSize(totalBytes);}
    else bar.removeAttribute('value');
    const percent=totalBytes?Math.floor(100*(completedBytes||0)/totalBytes):0;
    const bucket=Math.floor(percent/5);
    let message='';
    if(phase==='checking')message='Checking for saved games…';
    if(phase==='downloading')message=percent+'% downloaded. Keep the Hub open and connected.';
    if(phase==='finishing')message='Finishing offline setup…';
    if(phase==='ready')message='Ready offline';
    if(phase==='paused')message=state.error||'Connect to the internet to finish downloading. Saved files will be reused.';
    // Announce progress in five-percent steps while the progress element tracks every update.
    if(phase!==panel.dataset.phase||bucket!==lastBucket||!busy){
      panel.dataset.phase=phase;lastBucket=bucket;
      status.textContent=message;summary.textContent=message;
      summary.hidden=phase==='idle'||phase==='ready';
      if(intro)intro.hidden=installed||phase==='ready';
    }
    if(!busy)started=false;
    if(phase==='idle')previewSize();
  }

  // Recover a cold or interrupted library without waiting for a network check.
  // A worker and index.html can both arrive before a game's scripts and art.
  // Count only intact sets from the saved inventory, including shared assets.
  async function completeGames(){
    const registrations=await sw.getRegistrations();
    const active=new Set();
    for(const reg of registrations){
      const repo=/^\/([a-z0-9][a-z0-9-]*)\/$/.exec(new URL(reg.scope).pathname)?.[1];
      if(repo&&reg.active?.state==='activated'&&new URL(reg.active.scriptURL).pathname==='/'+repo+'/sw.js')active.add(repo);
    }
    const complete=new Set();
    if(!active.size)return complete;
    const meta=await caches.open('benny-offline-meta-v1');
    const response=await meta.match(new URL('./offline-manifest.json',location.href));
    if(!response)return complete;
    const manifest=await response.json();
    if(!Array.isArray(manifest.games)||!Array.isArray(manifest.assets))return complete;
    const library=await caches.open('benny-offline-library-v1');
    // Cache keys let us check for missing files without opening 1 GB of responses.
    // The worker checks content hashes on write and revisions on every update.
    const present=new Set((await library.keys()).map(request=>request.url));
    const shared=new URL('./shared/',location.href).href;
    const missing=new Set();
    for(const entry of manifest.assets){
      const url=new URL(entry.url,location.href);
      if(present.has(url.href))continue;
      if(url.href.startsWith(shared))return complete;
      missing.add(url.pathname.split('/')[1]);
    }
    for(const repo of manifest.games){
      if(active.has(repo)&&!missing.has(repo)&&present.has(new URL('/'+repo+'/index.html',location.href).href))complete.add(repo);
    }
    // Show n Sound also reads the Matchy Match card packs.
    if(!complete.has('bennys-matchy-match'))complete.delete('bennys-show-n-sound');
    return complete;
  }
  function useSavedGames(saved){
    offlineGames.clear();
    for(const game of saved)offlineGames.add(game);
  }
  async function activateGame(repo){
    const scope='/'+repo+'/';
    const reg=await sw.register(scope+'sw.js',{scope});
    const item=reg.installing||reg.waiting||reg.active;
    if(!item||item.state==='redundant')throw Error('Game setup failed.');
    if(item.state!=='activated')await new Promise((resolve,reject)=>{
      function changed(){
        if(item.state!=='activated'&&item.state!=='redundant')return;
        item.removeEventListener('statechange',changed);
        if(item.state==='activated')resolve();else reject(Error('Game setup failed.'));
      }
      item.addEventListener('statechange',changed);
      changed();
    });
  }
  function prepareGame(repo){
    if(!/^[a-z0-9][a-z0-9-]{0,99}$/.test(repo)||repo==='bennyshub')return Promise.resolve(false);
    if(!pending.has(repo)){
      const task=(async()=>{
        let timer;
        try{
          await restored;
          if(offlineGames.has(repo))return true;
          const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Game setup timed out.')),30000);});
          await Promise.race([activateGame(repo),timeout]);
          return true;
        }catch{return false;}finally{clearTimeout(timer);}
      })();
      pending.set(repo,task);
    }
    return pending.get(repo);
  }
  async function update(state){
    const id=++sequence;
    const games=state.games||[];
    if(state.phase==='downloading')games.forEach(prepareGame);
    if(state.phase==='paused'){
      render(state);
      await restored;
      const available=await completeGames().catch(()=>new Set());
      if(id===sequence)useSavedGames(available);
      return;
    }
    if(state.phase!=='ready'){render(state);return;}
    render({...state,phase:'finishing'});
    const results=await Promise.all(games.map(prepareGame));
    if(id!==sequence)return;
    games.forEach((game,i)=>{
      if(results[i])offlineGames.add(game);
      else pending.delete(game);
    });
    if(results.includes(false)){
      render({...state,phase:'paused',error:'Some games need to finish setup. Reconnect and choose Resume download.'});
    }else render(state);
  }
  function begin(){
    remember();
    if(started||!worker())return;
    ++sequence;started=true;pending.clear();
    render({phase:'checking'});
    navigator.storage?.persist?.().catch(()=>{});
    worker().postMessage({type:'HUB_DOWNLOAD_OFFLINE'});
  }
  function ready(){
    if(installed||requested())begin();
    else worker()?.postMessage({type:'HUB_GET_OFFLINE_STATUS'});
  }
  describeInstall();
  button.addEventListener('click',begin);
  drawer.addEventListener('toggle',previewSize);
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();promptEvent=event;describeInstall();
  });
  function markInstalled(){
    installed=true;promptEvent=null;describeInstall();begin();
  }
  installButton.addEventListener('click',async()=>{
    if(!promptEvent)return;
    const event=promptEvent;promptEvent=null;describeInstall();
    try{
      await event.prompt();
      if((await event.userChoice).outcome==='accepted'&&!installed)markInstalled();
    }catch{describeInstall();}
  });
  window.addEventListener('appinstalled',markInstalled);
  if(!sw||!window.isSecureContext){
    status.textContent='Offline downloads need a supported browser and a secure connection.';
    return;
  }
  const restored=completeGames().then(useSavedGames).catch(()=>{});
  sw.addEventListener('message',event=>{
    if(event.source!==worker())return;
    if(event.data?.type==='HUB_OFFLINE_STATUS')update(event.data);
    if(event.data?.type==='HUB_OFFLINE_SIZE'){
      previewing=false;
      if(!started)showSize(event.data.totalBytes);
    }
  });
  sw.addEventListener('controllerchange',()=>{started=false;previewing=false;ready();});
  window.addEventListener('online',()=>{if(installed||requested())begin();else previewSize();});
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState!=='visible')return;
    if((installed||requested())&&navigator.onLine){started=false;begin();}
    else worker()?.postMessage({type:'HUB_GET_OFFLINE_STATUS'});
  });
  // Never wait on a stalled update request before using an installed worker.
  if(sw.controller)ready();
  sw.register('./service-worker.js').then(async value=>{
    registration=value;
    await sw.ready;
    if(!started)ready();
  }).catch(()=>{
    if(!worker())status.textContent='Reopen the Hub while connected to start offline setup.';
  });
})();
