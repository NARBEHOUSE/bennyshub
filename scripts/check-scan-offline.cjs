'use strict';
// Start scripts/serve-local.cjs before this check. Use a fresh browser profile.
const {chromium, expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const base=new URL('/bennyshub/',process.env.HUB_TEST_ORIGIN||'http://127.0.0.1:4173');
let browser;
(async()=>{
  const worker=await fs.readFile(path.join(root,'service-worker.js'),'utf8');
  const current=worker.match(/const CACHE='([^']+)'/)[1];
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage(),errors=[];
  await context.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base.href);
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  for (const name of ['platform','scan-manager','choice-scan','choice-scan-adapter','scan-settings','scan-status-badge',
    'switch-input','switch-runtime','switch-settings','settings-code','settings-code-panel','hub-rows','aim-pause','shot','choose-lane','sports-menu']) {
    const file=name+'.js';
    const expected=crypto.createHash('sha256').update(await fs.readFile(path.join(root,'shared',file))).digest('hex');
    const hash=await page.evaluate(async({file,current})=>{
      const cache=await caches.open(current),r=await cache.match(new URL('./shared/'+file,location.href).href);
      if(!r)return 'missing';
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
    },{file,current});
    assert.equal(hash,expected,file);
  }
  await context.setOffline(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#modal-cancel').click();
  await page.locator('#screen-home [data-target="settings"]').click();
  await page.waitForFunction(()=>settingsOwnsScan());
  await expect(page.locator('#code-tile-number')).toHaveText('A5');
  await page.locator('#settings-scanning').click();
  await page.evaluate(()=>NarbeScanManager.updateSettings({autoScan:false,scanSpeedIndex:4}));
  assert.equal(await page.evaluate(()=>NarbeScanManager.getScanInterval()),5000);
  await expect(page.locator('#scanspeed-toggle')).toBeEnabled();
  await expect(page.locator('#parking-toggle')).toBeDisabled();
  await page.locator('#autoscan-toggle').click();
  await expect(page.locator('#parking-toggle')).toBeEnabled();
  await expect(page.locator('#screen-settings')).toHaveAttribute('data-selected','autoscan-toggle');
  await page.locator('#autoscan-toggle').click();
  assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().autoScan),true);
  await page.locator('#autoscan-toggle').click();
  assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().autoScan),false);
  await page.locator('#settings-back').click();
  await page.locator('#settings-code').click();
  await page.locator('#code-enter').click();
  await page.keyboard.type('bbp',{delay:80});
  await page.locator('#code-key-review').click();
  await expect(page.locator('#code-cancel')).toBeFocused();
  await page.locator('#code-use').click();
  await expect(page.locator('#code-number')).toHaveText('BBP');
  await page.reload();
  await page.locator('#modal-cancel').click();
  assert.equal(await page.evaluate(()=>NarbeScanManager.getSettings().selectionActivation),'press');
  // Restore a remapped profile from the offline keypad, including its two-key trial.
  const profile = require('../shared/settings-code.js').decode('A5');
  profile.scan.switchBindings.scan.code='ArrowLeft';
  profile.scan.switchBindings.select.code='ArrowRight';
  const arrows = require('../shared/settings-code.js').encode(profile);
  await page.locator('#screen-home [data-target="settings"]').click();
  await page.waitForFunction(()=>settingsOwnsScan());
  await page.locator('#settings-code').click();
  await page.locator('#code-enter').click();
  await page.keyboard.type(arrows.toLowerCase(),{delay:80});
  await page.locator('#code-key-review').click();
  await page.locator('#code-use').click();
  await expect(page.locator('#code-settings')).toHaveAttribute('data-phase','trial');
  for(const code of ['ArrowLeft','ArrowRight']) {
    await page.waitForTimeout(350);
    await page.keyboard.press(code,{delay:40});
  }
  await expect(page.locator('#code-number')).toHaveText(arrows);
  await page.reload();
  await page.waitForFunction(()=>NarbeScanManager.isInputReady());
  assert.deepEqual(await page.evaluate(()=>NarbeScanManager.getSwitchPreferences().switchBindings),profile.scan.switchBindings);
  assert.deepEqual(errors,[]);
  console.log('Offline mobile settings passed for',current,'including exact cached scripts, Auto Scan confirmation, code review, application and reload.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>browser?.close());
