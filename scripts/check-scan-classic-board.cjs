// Games live in their own repos: ../GAMES/<repo>, served at /<repo>/.
const gameRepo=folder=>{const {MOVED}=require('./big-games.cjs');return Object.keys(MOVED).find(repo=>MOVED[repo]===folder)||folder;};
const {chromium,expect}=require('@playwright/test');const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=process.env.CLASSIC_SCAN_ARTIFACTS?path.resolve(process.env.CLASSIC_SCAN_ARTIFACTS):path.join(root,'artifacts/scan-completion-classic'),report={apps:[],errors:[]};let browser,page;
(async()=>{await fs.mkdir(out,{recursive:true});browser=await chromium.launch({executablePath:process.env.HUB_BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
for(const app of ['BENNYSTICTACTOE','BENNYSCONNECTFOUR','BENNYSCHESS','BENNYSCHECKERS']){
 const pieceGame=app==='BENNYSCHESS'||app==='BENNYSCHECKERS';
 const entry={app,surfaces:[],checks:[]};report.apps.push(entry);const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});await context.addInitScript(()=>{window.__speech=[];let active;Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Test English',lang:'en-US'}],addEventListener(){},removeEventListener(){},cancel(){active=null},speak(u){active=u;window.__speech.push(u.text);u.onstart?.();setTimeout(()=>{if(active===u)u.onend?.()},250)}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}});page=await context.newPage();page.on('pageerror',e=>report.errors.push({app,error:e.message}));await page.clock.install({time:new Date('2026-10-03T12:00:00Z')});await page.clock.pauseAt(new Date('2026-10-03T12:00:01Z'));await page.goto((process.env.HUB_TEST_ORIGIN||'http://127.0.0.1:4173')+'/'+gameRepo(app)+'/index.html');const tick=ms=>page.clock.runFor(ms);await tick(300);await page.waitForFunction(()=>window.classicChoice?.getState()?.active);
 const state=()=>page.evaluate(()=>classicChoice.getState()),items=()=>page.evaluate(()=>classicChoice.getItems());const tap=async key=>{await page.keyboard.down(key);await tick(1);await page.keyboard.up(key);await tick(60)};const click=async label=>{await page.getByRole('button',{name:label,exact:typeof label==='string'}).click({force:true});await tick(70)};const prefs=async patch=>{await page.evaluate(p=>NarbeScanManager.updateSettings(p),patch);await tick(0)};
 await prefs({autoScan:false,inputSensitivityIndex:0,parking:'off',waitForSpeech:false,spaceBrake:true});
 async function silence(){await page.evaluate(()=>{NarbeVoiceManager.cancel();__speech.length=0})}
 async function blank(){assert.equal((await state()).index,-1);const before=await state();await silence();await tap('Enter');assert.equal((await state()).context,before.context);assert.equal((await state()).index,-1);assert.deepEqual(await page.evaluate(()=>__speech.filter(Boolean)),[])}
 async function surface(label){const choices=await items();assert.equal((await state()).index,-1,label+' starts blank');await blank();for(let i=0;i<choices.length;i++){await tap('Space');assert.equal((await state()).index,i,label+' step '+i)}await silence();await tap('Space');await blank();await tap('Space');await silence();await page.keyboard.down('Space');await page.clock.fastForward(3000);await page.keyboard.up('Space');await tick(60);await blank();entry.surfaces.push({label,choices});}
 await surface('Main');await click('Settings');await surface('Settings');
 await click(/^Auto Scan\b/i);const settingId=(await state()).id;assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().autoScan),true);await tap('Enter');assert.equal((await state()).id,settingId);assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().autoScan),false);await click(/^Scan Speed\b/i);const speedId=(await state()).id;await tap('Enter');assert.equal((await state()).id,speedId);entry.checks.push('Auto and Speed preserve selected option through pointer and switch redraw');
 await page.evaluate(()=>NarbeVoiceManager.updateSettings({ttsEnabled:false}));
 await prefs({autoScan:true,scanSpeedIndex:0});
 await click('Back');
 const homeIndex=(await state()).index;
 if(homeIndex>=0) assert.match((await items())[homeIndex].label,/Settings/i);
 await tick(1000);
 const selected=(homeIndex+1)%(1+(await items()).length);
 assert.equal((await state()).index,selected);
 await tap('Space');assert.equal((await state()).braked,true);
 assert.equal(await page.locator('[data-narbe-scan-paused]').evaluate(e=>getComputedStyle(e).outlineStyle),'dotted');
 await tick(3000);assert.equal((await state()).index,selected);
 await page.screenshot({animations:'disabled',path:path.join(out,app+'-paused.png')});
 await tap('Space');await tick(939);assert.equal((await state()).index,selected);
 await tick(1);assert.equal((await state()).index,selected+1===(await items()).length?-1:selected+1);
 entry.checks.push('Space brake freezes and resumes after the full interval with rendered dotted feedback');
 await prefs({autoScan:false});await click(/^Two Players?$/i);await surface('Legal board choices');
 if(pieceGame){
   await tap('Space');const pieceId=(await state()).id;await tap('Enter');
   await surface('Legal destinations and cancel');
   const choices=await items();assert.equal(choices.at(-1).id,'cancel');
   for(const choice of choices)await tap('Space');
   await tap('Enter');assert.equal((await state()).id,pieceId);
   entry.checks.push('Returning from destination selection restores the exact parent piece');
   for(let i=0,n=(await items()).length;i<n&&(await state()).index!==-1;i++)await tap('Space');
   await blank();
 }
 const boardSelector=app==='BENNYSTICTACTOE'?'#game-board':app==='BENNYSCONNECTFOUR'?'#connect-four-board':'#checkers-board';const boardBounds=await page.locator(boardSelector).boundingBox();await prefs({autoScan:true,scanSpeedIndex:0,parking:'chosen'});await tap('Enter');assert.equal((await state()).parked,true);const parkedBounds=await page.locator(boardSelector).boundingBox();assert.ok(Math.abs(parkedBounds.width-boardBounds.width)<1&&Math.abs(parkedBounds.height-boardBounds.height)<1,'Parked does not resize the game board');await page.screenshot({animations:'disabled',path:path.join(out,app+'-board-parked.png')});await page.keyboard.down('Enter');await page.clock.fastForward(6000);await page.keyboard.up('Enter');await tick(70);assert.match((await state()).context,/^(?:game|turn):/,'holding Enter no longer pauses');await prefs({autoScan:false,parking:'off'});while((await state()).index!==-1)await tap('Space');assert.equal((await items()).at(-1).label,'Pause','Pause is the last board scan stop');{const last=(await items()).length-1;let guard=last+3;while((await state()).index!==last&&guard--)await tap('Space');await page.evaluate(()=>{NarbeVoiceManager.cancel();__speech.length=0});await tap('Enter')}assert.match((await state()).context,/^(?:pause|menu:pause)(?::|$)/);assert.equal((await state()).index,-1);entry.checks.push('Pause is the last scan stop on the board and holding Enter in play no longer pauses');
 await prefs({autoScan:false,parking:'off'});await surface('Pause');await click('Settings');await surface('Pause Settings');await click('Back');await click(/^Continue(?: Game)?$/);assert.equal((await state()).index,-1);await tap('Space');await tap('Enter');if(pieceGame){await tap('Space');await tap('Enter')}await tick(600);assert.ok((await state()).active);assert.equal((await state()).index,-1);entry.checks.push('A real legal move still works and the next stationary turn starts blank');
 if(app==='BENNYSTICTACTOE'){
   await page.evaluate(()=>[3,1,4,2].forEach(playerMove));
   await surface('Game-over decisions');
 } else if(pieceGame){
   await page.evaluate(()=>showMenu('result',null,'Fixture result'));
   await surface('Game-over decisions');
 } else {
   await page.evaluate(()=>gameOver('Fixture result'));
   await surface('Game-over decisions');
 }
 await click('Main Menu');await prefs({autoScan:true,parking:'auto',loopsBeforeParking:1,scanSpeedIndex:0});const n=(await items()).length;for(let i=0;i<n+1;i++)await tick(1000);assert.equal((await state()).parked,true);entry.checks.push('Automatic parking stops on the recurring blank after one loop');
 await prefs({parking:'off',waitForSpeech:true});await page.evaluate(()=>NarbeVoiceManager.updateSettings({ttsEnabled:true}));await click('Settings');await tick(1000);assert.equal((await state()).index,-1);await tick(400);assert.equal((await state()).index,0);await tick(1000);assert.equal((await state()).index,0);await tick(400);assert.equal((await state()).index,1);entry.checks.push('Fresh menu and item speech own the Wait interval');
 await context.close();console.log('PASS '+app+' ('+entry.surfaces.length+' surface categories)');
}
assert.deepEqual(report.errors,[]);report.result='passed';})().catch(async e=>{report.result='failed';report.failure=e.stack;console.error(e);process.exitCode=1;if(page&&!page.isClosed()){report.state=await page.evaluate(()=>({scan:window.classicChoice?.getState(),items:window.classicChoice?.getItems(),body:document.body.innerText})).catch(()=>null);await page.screenshot({path:path.join(out,'board-failure.png')}).catch(()=>{})}}).finally(async()=>{await browser?.close();await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'board-report.json'),JSON.stringify(report,null,2))});
