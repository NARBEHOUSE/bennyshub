// Run against an unpacked, temporary Companion with only the local test player
// enabled. All page requests are intercepted. No accounts or media are needed.
const {chromium,expect}=require('@playwright/test');
const path=require('node:path'),fs=require('node:fs/promises'),os=require('node:os'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:4173';
const playerURL=origin+'/bennyshub/test-player.html';
const executablePath=process.argv.find(arg=>arg.startsWith('--browser-path='))?.slice(15)||process.env.HUB_BROWSER_PATH;
const pageHTML='<input id="typing"><video></video><script>window.pageKeys=[];addEventListener("keydown",e=>pageKeys.push(e.code));</script>';
let context,work;
(async()=>{
  work=await fs.mkdtemp(path.join(os.tmpdir(),'benny-player-switches-'));
  const dir=path.join(work,'extension');
  await fs.cp(path.join(root,'extension'),dir,{recursive:true});
  const manifest=JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'));
  manifest.host_permissions=['http://127.0.0.1/*'];
  await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(manifest));
  // The original toolbar uses closed shadow DOM. Open the test copy only
  // to inspect the exact names, spoken warning, and Cancel-first order.
  const content=path.join(dir,'player-content.js');
  const fixtureVoice='window.NarbeVoiceManager={...NarbeVoiceManager,speak(text,options){document.documentElement.dataset.spoken=text;return {started:Promise.resolve(true),finished:Promise.resolve(),cancel(){}};}};\n';
  await fs.writeFile(content,fixtureVoice+(await fs.readFile(content,'utf8')).replace("mode:'closed'","mode:'open'"));
  context=await chromium.launchPersistentContext(path.join(work,'profile'),{
    ...(executablePath?{executablePath}:{channel:'chromium'}),headless:true,
    args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+dir,'--load-extension='+dir]
  });
  const errors=[];
  context.setDefaultTimeout(6000);
  context.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
  const hubScripts=['switch-input.js','switch-runtime.js','platform.js','scan-manager.js','extension-client.js'];
  const hubHTML='<p id="switch-settings">Player test</p><script>window.settingsOwnsScan=()=>true;</script>'+
    hubScripts.map(name=>'<script src="/bennyshub/shared/'+name+'"></script>').join('');
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url===origin+'/bennyshub/index.html')return route.fulfill({contentType:'text/html',body:hubHTML});
    const script=hubScripts.find(name=>url===origin+'/bennyshub/shared/'+name);
    if(script)return route.fulfill({contentType:'application/javascript',path:path.join(root,'shared',script)});
    if(url===playerURL)return route.fulfill({contentType:'text/html',body:pageHTML});
    return route.abort();
  });
  const hub=await context.newPage();
  await hub.goto(origin+'/bennyshub/index.html');
  await hub.waitForFunction(()=>window.BennyExtension?.supports('switch-input-v1'));
  const pair=(scan,select)=>({version:1,scan:{type:'key',code:scan},select:{type:'key',code:select}});
  const request=(action,payload)=>hub.evaluate(({action,payload})=>BennyExtension.request(action,payload),{action,payload});
  // Use the real scan manager for launch and live updates, including the
  // press-time repeatWhileHeld override. Only release mode uses that flag.
  const settings=await hub.evaluate(async switchBindings=>{
    NarbeScanManager.setScanSpeedIndex(0);
    await NarbeScanManager.saveSwitchPreferences({switchBindings,selectionActivation:'press'});
    return NarbeScanManager.getSettings();
  },pair('KeyF','KeyJ'));
  assert.equal(settings.pressHoldShortcuts,false);assert.equal(settings.repeatWhileHeld,'once');
  const pending=context.waitForEvent('page');
  await request('OPEN_STREAM',{url:playerURL,settings});
  const player=await pending;await player.waitForURL(playerURL);await player.bringToFront();
  const dock=player.locator('#benny-player-controls');
  await dock.waitFor();await expect(dock).toHaveAttribute('data-version','1.2.1');
  const selected=command=>expect(dock).toHaveAttribute('data-selected',command);
  const scanState=mode=>expect(dock).toHaveAttribute('data-scan-state',mode);
  const tap=async(key,ms=80)=>{await player.keyboard.press(key);await player.waitForTimeout(ms);};
  const sync=async patch=>{await request('SYNC_SCAN',patch);await player.waitForTimeout(150);};
  const scanTo=async(command,key='f')=>{
    for(let i=0;i<16&&await dock.getAttribute('data-selected')!==command;i++)await tap(key);
    await selected(command);
  };
  await selected('park');await expect(dock.locator('[role=status]').first()).toContainText('F: next | J: select');
  for(const key of ['Space','Enter','NumpadEnter'])await tap(key);
  await selected('park');assert.deepEqual(await player.evaluate(()=>pageKeys),[]);
  await player.keyboard.down('f');await selected('play');await player.keyboard.down('f');
  await player.waitForTimeout(3100);await selected('play');await player.keyboard.up('f');await player.waitForTimeout(100);await selected('play');
  await hub.evaluate(()=>NarbeScanManager.saveSwitchPreferences({pressHoldShortcuts:true,longPressShortcuts:false}));
  await expect(dock.locator('[role=status]').first()).toContainText('Hold F: back');
  await player.keyboard.down('f');await selected('back');await player.keyboard.down('f');
  await player.waitForTimeout(2600);assert.equal(await dock.getAttribute('data-selected'),'back');
  await selected('play'); // First backward step at three seconds.
  await hub.evaluate(()=>NarbeScanManager.setScanSpeedIndex(1));
  await player.waitForTimeout(1300);assert.equal(await dock.getAttribute('data-selected'),'play');
  await selected('park');await selected('return'); // One blank stop, then wrap backwards.
  await player.keyboard.up('f');await player.waitForTimeout(2150);await selected('return');
  await hub.evaluate(()=>NarbeScanManager.setScanSpeedIndex(0));
  await player.keyboard.down('f');await selected('park');
  await player.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await player.waitForTimeout(3150);await selected('park');await player.keyboard.up('f');
  await scanTo('mute');await player.keyboard.down('j');
  await expect(player.locator('video')).toHaveJSProperty('muted',true);
  await player.keyboard.down('j');await player.waitForTimeout(3150);await player.keyboard.up('j');
  await expect(player.locator('video')).toHaveJSProperty('muted',true);
  await player.waitForTimeout(80);
  console.log('PASS Hub opt-in, immediate step, timed reverse, live speed, wrap, release, visibility and no Select repeat');
  await scanTo('help');await player.keyboard.down('j');await expect(dock).toHaveAttribute('data-menu','help');await player.keyboard.up('j');await player.waitForTimeout(80);await selected('park');
  await scanTo('back-player');await tap('j');await expect(dock).toHaveAttribute('data-menu','player');
  console.log('PASS remapping, old-key suppression, press once, hold and Help');
  await sync({selectionActivation:'release',longPressShortcuts:false});
  await player.keyboard.down('f');await player.waitForTimeout(3120);await selected('park');await player.keyboard.up('f');await selected('play');await player.waitForTimeout(80);
  await player.keyboard.down('f');await sync({switchBindings:pair('KeyD','KeyK')});await player.keyboard.up('f');await selected('play');
  await player.keyboard.down('d');await player.evaluate(()=>dispatchEvent(new Event('blur')));await player.keyboard.up('d');await player.evaluate(()=>dispatchEvent(new Event('focus')));await selected('play');
  await sync({longPressShortcuts:true,repeatWhileHeld:'once'});
  await player.keyboard.down('d');await player.waitForTimeout(3100);await selected('play');await player.keyboard.up('d');await selected('back');
  await sync({repeatWhileHeld:'game'});await player.keyboard.down('d');await selected('play');await selected('park');await player.keyboard.up('d');
  console.log('PASS release, rebinding and blur mid-hold, taps only, once, reverse');
  for(const mode of ['press','release']){
    await sync({selectionActivation:mode,inputSensitivity:300});await player.waitForTimeout(330);
    const before=await dock.getAttribute('data-scan-index');
    await tap('d',10);await tap('d',10);assert.equal(Number(await dock.getAttribute('data-scan-index')),Number(before)+1);
    await player.waitForTimeout(330);
  }
  await sync({selectionActivation:'press',inputSensitivity:50,autoScan:true,spaceBrake:true});
  await scanState('running');await player.keyboard.down('d');await scanState('paused');
  const braking=await dock.getAttribute('data-selected');await player.waitForTimeout(3150);
  await selected(braking);await scanState('paused');await player.keyboard.up('d');
  const frozen=await dock.getAttribute('data-selected');await player.waitForTimeout(1200);await selected(frozen);
  await tap('d');await scanState('running');await sync({autoScan:false});
  console.log('PASS shared sensitivity, toggle brake, live mode changes');
  for(const key of ['Escape','Backspace','cancel','confirm']){
    await scanTo('suspend','d');await tap('k');
    await expect(dock).toHaveAttribute('data-menu','unlock');await selected('park');
    const message=await dock.locator('#unlock-warning').innerText();assert.match(message,/127\.0\.0\.1.*Switch scanning stops.*help to return/);
    assert.equal(await player.locator('html').getAttribute('data-spoken'),message);
    await tap('k');await selected('park');await tap('d');await selected('unlock-cancel');
    if(key==='confirm'){await tap('d');await selected('unlock-confirm');await tap('k');}
    else await tap(key==='cancel'?'k':key);
    await expect(dock).toHaveAttribute('data-access',key==='confirm'?'browser':'controls');
  }
  await player.locator('#typing').focus();await player.keyboard.type('dk ');assert.equal(await player.locator('#typing').inputValue(),'dk ');
  await player.keyboard.press('Alt+Shift+B');await expect(dock).toHaveAttribute('data-access','controls');
  await player.keyboard.press('Alt+Shift+B');await expect(dock).toHaveAttribute('data-menu','unlock');
  await player.keyboard.press('Escape');await expect(dock).toHaveAttribute('data-access','controls');
  await player.keyboard.press('Alt+Shift+B');await player.keyboard.press('Alt+Shift+B');await expect(dock).toHaveAttribute('data-access','browser');
  await player.keyboard.press('Alt+Shift+B');await expect(dock).toHaveAttribute('data-access','controls');
  await sync({autoScan:true,parking:'chosen'});await tap('k');await scanState('parked');await expect(dock.locator('[role=status]').first()).toContainText('K: resume scanning');
  await tap('k');await selected('play');await sync({autoScan:false,parking:'off',switchBindings:pair('Enter','Space')});
  await tap('NumpadEnter');await selected('back');await scanTo('return','Enter');await player.keyboard.press('Space');
  await expect.poll(()=>player.isClosed()).toBe(true);assert.deepEqual(errors,[]);
  console.log('PASS warning, Cancel-first, Escape, Backspace, native typing, relock, parking, swapped keys, Hub return');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
  await context?.close();
  if(work&&path.dirname(work)===os.tmpdir()&&path.basename(work).startsWith('benny-player-switches-'))await fs.rm(work,{recursive:true,force:true,maxRetries:3});
});