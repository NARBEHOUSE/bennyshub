'use strict';
// Run beside scripts/serve-local.cjs. Use only disposable browser data and real switch events.
const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:4173';
async function play(browser,{auto=false,frame=false,hold=false,easy=false,release=false,pointer=null,sweep=false}={}){
  const context=await browser.newContext({hasTouch:pointer?.includes('touch')||false,serviceWorkers:'block',viewport:{width:960,height:640}});
  try {
    await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await context.addInitScript(prefs=>{
      if (window!==top) return;
      localStorage.setItem('narbe-scan-settings',JSON.stringify(prefs));
      localStorage.setItem('narbe-voice-settings','{"ttsEnabled":false}');
      localStorage.setItem('narbe-graphics-settings','{"version":1,"quality":"low"}');
    },{selectionActivation:release?'release':'press',longPressShortcuts:false,incrementalAimCharge:!sweep,
      autoScan:auto,scanSpeedIndex:0,parking:'off',waitForSpeech:false,pressHoldShortcuts:hold});
    const p=await context.newPage(), errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error'&&/Ballista (frame error|startup failed)/.test(m.text()))errors.push(m.text())});
    await p.clock.install({time:new Date('2026-01-01T12:00:00Z')});
    await p.clock.pauseAt(new Date('2026-01-01T12:00:01Z'));
    let f=p.mainFrame();
    if(frame){
      await p.goto(base+'/bennyshub/index.html');
      await p.clock.runFor(300);
      if(await p.locator('#modal-cancel').isVisible())await p.locator('#modal-cancel').click();
      await p.clock.runFor(200);
      await p.evaluate(()=>showIframe('/bennys-ballista/',"Benny's Ballista"));
      await expect.poll(async()=>{await p.clock.runFor(80);return p.frames().some(x=>x.url().includes('/bennys-ballista/'))}).toBe(true);
      f=p.frames().find(x=>x.url().includes('/bennys-ballista/'));
      await f.waitForLoadState('domcontentloaded');
      await f.evaluate(()=>window.focus());
    }else await p.goto(base+'/bennys-ballista/');
    const state=()=>f.evaluate(()=>({...RT.ui.__test.state(),bolts:RT.game.boltsUsed,
      hint:document.getElementById('controlHint').innerText, meter:document.getElementById('chargeLabel').innerText}));
    const jump=ms=>p.clock.fastForward(ms);
    const tap=async key=>{await p.keyboard.press(key);await jump(100)};
    async function choose(test){
      for(let i=0;i<24&&!test(await state());i++) {
        if(auto)await jump(1000);
        else await tap('Space');
      }
      const s=await state();
      assert.ok(test(s),'Could not select '+test+' in '+JSON.stringify(s));
      await tap('Enter');
    }
    await expect.poll(async()=>{
      await p.clock.runFor(80);
      return f.evaluate(()=>!!window.RT?.ui?.__test.state().choices.length);
    },{timeout:20000}).toBe(true);
    if(easy)await f.evaluate(()=>RT.game.setEasyAim(true));
    // Play Game → first kingdom → start → skip story → play → first ammunition.
    for(let i=0;i<6;i++)await choose(s=>s.scan===0);
    if(sweep){
      // Check the projected marker as well as the angle. A close-up can pin the
      // marker behind Pause for half the sweep while the game still turns.
      for(let bolt=0;bolt<3;bolt++){
        const s=await state();
        assert.equal(s.stage,'manual');
        assert.equal(s.bolts,bolt);
        assert.equal(s.range,0);
        assert.match(s.meter,/°/);
        assert.ok(await f.evaluate(()=>RT.game.viewState().overview));
        if(bolt===2)break;
        await p.mouse.move(300,250);
        await p.mouse.move(312,250);
        const observed=await f.evaluate(()=>{
          const samples=[],hud=document.getElementById('manualControls');
          const step=.05;
          const limit=RT.game.__test.yawLimitDeg();
          const ticks=Math.ceil((limit*3.4/RT.data.CFG.YAW_DEG_PER_S)/step);
          for(let j=0;j<ticks;j++){
            RT.ui.tick(step);RT.game.update(step);
            if(j%4)continue;
            const rect=hud.getBoundingClientRect();
            samples.push({left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,
              yaw:RT.ui.__test.state().yaw,dir:document.getElementById('controlHint').textContent});
          }
          return {samples,limit,width:innerWidth,height:innerHeight};
        });
        const {samples,limit,width,height}=observed;
        assert.ok(samples.every(q=>q.left>0&&q.right<width&&q.top>0&&q.bottom<height-40));
        assert.ok(samples.some(q=>q.yaw<-.9*limit)&&samples.some(q=>q.yaw>.9*limit));
        for(const dir of ['left','right']){
          const sign=dir==='left'?-1:1;
          assert.ok(samples.some((q,j)=>j>1&&q.dir.includes('moving '+dir)&&
            sign*(q.left-samples[j-2].left)>1&&sign*(q.yaw-samples[j-2].yaw)>0));
        }
        await p.keyboard.press('Enter');
        assert.equal((await state()).charging,true);
        assert.equal((await state()).range,0);
        assert.equal(await f.evaluate(()=>RT.game.viewState().overview),false);
        await p.clock.runFor(185);
        assert.ok((await state()).range>0);
        await tap('Enter');
        assert.equal((await state()).bolts,bolt+1);
        await f.evaluate(()=>{
          for(let n=0;n<800&&RT.ui.__test.state().stage==='flight';n++){
            RT.ui.tick(.04);RT.game.update(.04);
          }
        });
        await p.clock.runFor(100);
        assert.equal((await state()).stage,'ammo');
        await choose(v=>v.scan===0);
      }
      assert.deepEqual(errors,[]);console.log('PASS two complete sweeps and third-shot camera',{frame,release});
      return;
    }
    async function clickFire() {
      const b=await f.locator('#btnPointerFire').boundingBox();
      assert.ok(b);
      const point=[b.x+b.width/2,b.y+b.height/2];
      if(pointer.includes('touch'))await p.touchscreen.tap(...point);
      else await p.mouse.click(...point);
      await jump(100);
    }
    if(pointer==='touch'){
      // Pick a reachable point on the field. The marker will move under the same finger.
      const hit=await f.evaluate(()=>{
        const canvas=document.querySelector('#cvWrap>canvas:not(#minimap)'), b=canvas.getBoundingClientRect();
        const ammo=RT.game.availableAmmo().find(a=>a.id===RT.ui.__test.state().ammo);
        for(const dy of [0,.08,.15,-.04,.25,-.12,.32])for(const dx of [.08,-.08,.14,-.14,.04,-.04,0]){
          const x=Math.round(b.left+(.5+dx)*b.width), y=Math.round(b.top+(.5+dy)*b.height);
          if(document.elementFromPoint(x,y)!==canvas)continue;
          const aim=RT.game.aimAtPointer(x,y,ammo);
          if(aim?.reachable&&aim.rangePct>2&&Math.abs(aim.yawRad)>.002)return {x,y};
        }
      });
      assert.ok(hit);
      const box=frame?await (await f.frameElement()).boundingBox():{x:0,y:0};
      await p.touchscreen.tap(hit.x+box.x,hit.y+box.y);await jump(100);
      assert.equal((await state()).bolts,0);
      assert.ok(Math.abs((await state()).yaw)>0);
      await clickFire();
    }else if(easy){
      assert.equal((await state()).stage,'target');
      await choose(s=>s.scan===0);
    }else{
      assert.equal((await state()).stage,'manual');
      await choose(s=>s.hint.startsWith('Aim right'));
      assert.equal((await state()).yaw,1);
      await tap('Enter');assert.equal((await state()).yaw,2);
      await choose(s=>s.hint.startsWith('Aim left'));
      assert.equal((await state()).yaw,1);assert.equal((await state()).meter,'1° R');
      await choose(s=>s.hint.startsWith('Charge'));
      assert.equal((await state()).charging,true);assert.equal((await state()).range,0);
      if(hold){
        await tap('Space');await p.keyboard.down('Enter');await jump(2000);
        await p.keyboard.down('Enter');await jump(2999);
        assert.equal((await state()).range,5);assert.equal((await state()).screen,'');
        await jump(1);await p.keyboard.up('Enter');
        assert.equal((await state()).screen,'pause');assert.equal((await state()).bolts,0);
      }else{
        await choose(s=>s.hint.startsWith('More power'));assert.equal((await state()).range,5);
        await tap('Enter');assert.equal((await state()).range,10);
        await choose(s=>s.hint.startsWith('Less power'));assert.equal((await state()).range,5);
        if(pointer)await clickFire();
        else await choose(s=>s.hint.startsWith('Fire'));
      }
    }
    if(!hold){assert.equal((await state()).bolts,1);assert.equal((await state()).stage,'flight')}
    assert.deepEqual(errors,[]);console.log('PASS', {auto,frame,hold,easy,release,pointer});
  }finally{await context.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
  try{for(const opts of [{},{frame:true},{auto:true},{hold:true},{release:true},{auto:true,release:true},{auto:true,easy:true},
    {pointer:'touch'},{pointer:'touch',frame:true},{pointer:'steps-touch'},{pointer:'steps-mouse'},
    {sweep:true,frame:true},{sweep:true,release:true}])await play(browser,opts)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
