// Hub first visit: "1 switch (auto scan)" or "2 switches", only when no scan setting was ever saved.
// Run with the preview server on 4173: node scripts/check-hub-switch-choice.cjs
const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const hubUrl='http://127.0.0.1:4173/bennyshub/index.html';
const tick=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
(async()=>{
  browser=await chromium.launch({headless:true});
  const errors=[];
  async function open(seed){
    const context=await browser.newContext(),page=await context.newPage();
    await context.route(/^https?:/,route=>new URL(route.request().url()).origin===new URL(hubUrl).origin?route.continue():route.abort());
    page.on('pageerror',e=>errors.push(e.message));
    // Record what the voice manager is asked to say, from the very first announcement.
    await page.addInitScript(()=>{window.__spoken=[];let manager;Object.defineProperty(window,'NarbeVoiceManager',{configurable:true,get:()=>manager,set(v){manager=v;if(v&&v.speak){const original=v.speak.bind(v);v.speak=(t,o)=>{window.__spoken.push(String(t));return original(t,o);};}}});});
    if(seed)await context.addInitScript(seed=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');for(const [k,v] of Object.entries(seed))localStorage.setItem(k,v);}},seed);
    await page.goto(hubUrl);
    return {context,page};
  }
  const selected=page=>page.locator('#fullscreen-modal .modal-content').getAttribute('data-selected');
  const press=async(page,key)=>{await page.keyboard.down(key);await tick(60);await page.keyboard.up(key);await tick(200);};
  const scan=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('narbe-scan-settings')||'null'));

  // 1. Fresh browser, one switch: the choice is scanned by switch and turns Auto Scan on.
  {
    const {context,page}=await open();
    await expect(page.locator('#fullscreen-modal .modal-title')).toHaveText('How many switches do you use?');
    await expect(page.locator('#modal-fullscreen')).toBeHidden();
    await expect(page.locator('#modal-cancel')).toHaveText('2 switches');
    await press(page,'Space');assert.equal(await selected(page),'modal-one-switch','1 switch scans first');
    await press(page,'Space');assert.equal(await selected(page),'modal-cancel');
    await press(page,'Space');assert.equal(await selected(page),'modal-code');
    await press(page,'Space');await press(page,'Space');assert.equal(await selected(page),'modal-one-switch','scan stays in the prompt');
    await press(page,'Enter');
    await expect(page.locator('#fullscreen-modal')).toBeHidden();
    assert.equal((await scan(page))?.autoScan,true);
    assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().autoScan),true);
    assert.equal(await page.evaluate(()=>localStorage.getItem('narbe-hub-switch-choice')),'1');
    // Next visit: the ordinary fullscreen prompt, never the choice again.
    await page.reload();
    await expect(page.locator('#fullscreen-modal .modal-title')).toHaveText('Use Fullscreen for the Best Experience');
    await expect(page.locator('#modal-one-switch')).toBeHidden();await expect(page.locator('#modal-cancel')).toHaveText('Cancel');
    await context.close();
  }
  // 2. Fresh browser, two switches: nothing changes, and the choice is remembered.
  {
    const {context,page}=await open();
    await tick(300);
    assert.ok((await page.evaluate(()=>window.__spoken)).some(t=>t.startsWith('How many switches')),'the choice is spoken on open');
    await page.locator('#modal-cancel').click();
    await expect(page.locator('#fullscreen-modal')).toBeHidden();
    assert.equal(await scan(page),null,'2 switches saves no scan setting');
    assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().autoScan),false);
    await page.reload();
    await expect(page.locator('#fullscreen-modal .modal-title')).toHaveText('Use Fullscreen for the Best Experience');
    await context.close();
  }
  // 3. A saved scan setting never sees the choice and is never changed.
  {
    const saved=JSON.stringify({autoScan:false,scanSpeedIndex:3,inputSensitivityIndex:2,parking:'off',loopsBeforeParking:2,spaceBrake:true,waitForSpeech:false});
    const {context,page}=await open({'narbe-scan-settings':saved});
    await expect(page.locator('#fullscreen-modal .modal-title')).toHaveText('Use Fullscreen for the Best Experience');
    await expect(page.locator('#modal-one-switch')).toBeHidden();
    await page.locator('#modal-cancel').click();
    assert.equal(await page.evaluate(()=>localStorage.getItem('narbe-scan-settings')),saved);
    assert.equal(await page.evaluate(()=>localStorage.getItem('narbe-hub-switch-choice')),null);
    await context.close();
  }
  // Temporary first-visit scanning must never save settings on cancellation.
  {
    const {context,page}=await open();
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('#modal-code')).toBeFocused({timeout:15000});
    await press(page,'Enter');
    await expect(page.locator('#code-key-A')).toBeVisible();
    await expect(page.locator('#settings-back')).toHaveAccessibleName('Back to Setup');
    await press(page,'Escape');
    await expect(page.locator('#modal-code')).toBeVisible();
    assert.equal(await scan(page),null);
    assert.equal(await page.evaluate(()=>localStorage.getItem('narbe-hub-switch-choice')),null);
    await page.locator('#modal-code').click();
    await expect(page.locator('#code-entry')).toBeVisible();
    await page.keyboard.type('bbp',{delay:100});
    await page.locator('#code-key-review').click();
    await expect(page.locator('#code-cancel')).toBeFocused();
    assert.equal(await scan(page),null);
    await page.locator('#code-use').click();
    await expect(page.locator('#screen-home')).toBeVisible();
    assert.equal((await scan(page)).selectionActivation,'press');
    assert.equal(await page.evaluate(()=>localStorage.getItem('narbe-hub-switch-choice')),'code');
    await context.close();
  }
  // Restore actual key assignments on a new device. The user must be able
  // to operate the proposed buttons before the old ones can be displaced.
  {
    const {context,page}=await open();
    const codec=require('../shared/settings-code.js'),profile=codec.decode('A5');
    profile.scan.selectionActivation='press';
    profile.scan.rowScanning=true;
    profile.scan.switchBindings.scan.code='KeyF';
    profile.scan.switchBindings.select.code='KeyJ';
    profile.display.bgTheme='sunset';
    const code=codec.encode(profile);
    await page.locator('#modal-code').click();
    await expect(page.locator('#code-entry')).toBeVisible();
    await page.keyboard.type(code.toLowerCase(),{delay:85});
    await page.locator('#code-key-review').click();
    await page.locator('#code-use').click();
    await expect(page.locator('#code-trial')).toBeVisible();
    await tick(100); // Release guard also applies on entry to physical verification.
    await press(page,'KeyF');
    await expect(page.locator('#code-try-message')).toContainText('check Select');
    assert.equal(await scan(page),null);
    await press(page,'KeyJ');
    await expect(page.locator('#screen-home')).toBeVisible();
    assert.deepEqual((await scan(page)).switchBindings,profile.scan.switchBindings);
    const selection=()=>page.evaluate(()=>hubMenuScanner.getState().id);
    for (const key of ['Space','Enter','NumpadEnter']) await press(page,key);
    assert.equal(await selection(),null);
    await page.keyboard.down('KeyF');
    const first=await selection();
    assert.ok(first);
    await page.keyboard.down('KeyF');
    await page.keyboard.up('KeyF');
    assert.equal(await selection(),first);
    await tick(100);
    await page.evaluate(()=>GameHub.triggerAction('scan'));
    await tick(220);
    assert.notEqual(await selection(),first);
    await page.goto(new URL('#settings',hubUrl).href);
    await expect(page.locator('#code-tile-number')).toHaveText(code);
    await context.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Hub switch choice passed: first visit only, scanned and spoken, 1 switch turns Auto Scan on, 2 switches keeps defaults, remembered, first-visit codes, Cancel, remapping, hold and wrapper input, saved settings untouched.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>browser?.close());
