// Check layout and UI responses without invoking OS installation or real downloads.
// The full library and actual service workers are exercised by check-game-offline.cjs.
'use strict';
const {chromium,expect}=require('@playwright/test');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'hub-install-'));
const output=process.env.HUB_OFFLINE_REPORT_DIR||work;
process.chdir(work);
let browser;
(async()=>{
  browser=await chromium.launch({executablePath:process.env.HUB_BROWSER_PATH||chromium.executablePath(),headless:true});
  const ctx=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},isMobile:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
  const base='http://127.0.0.1:47721/bennyshub/';
  await ctx.route('**/*',route=>{
    const u=new URL(route.request().url()),name=decodeURIComponent(u.pathname.slice('/bennyshub/'.length));
    const file=path.resolve(root,name||'index.html');
    if(!u.href.startsWith(base)||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
    return route.fulfill({path:file});
  });
  await ctx.addInitScript(()=>{
    const worker={postMessage(message){
      if(message.type==='HUB_GET_OFFLINE_STATUS')window.report({phase:'idle'});
      if(message.type==='HUB_GET_OFFLINE_SIZE')window.report({totalBytes:1087132828},'HUB_OFFLINE_SIZE');
      if(message.type==='HUB_DOWNLOAD_OFFLINE')window.downloads++;
    }};
    window.downloads=0;
    const sw=Object.assign(new EventTarget(),{
      controller:worker,ready:Promise.resolve(),getRegistrations:async()=>[],
      async register(url){
        if(url==='/sample/sw.js'&&!window.repaired)throw Error('Simulated missing worker');
        return {active:{state:'activated'}};
      }
    });
    Object.defineProperty(navigator,'serviceWorker',{value:sw});
    window.report=(state,type='HUB_OFFLINE_STATUS')=>{
      const event=new Event('message');event.source=worker;event.data={type,...state};sw.dispatchEvent(event);
    };
  });
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);
  await page.locator('#modal-cancel').click();
  await page.locator('#hub-settings > summary').click();
  const download=page.locator('#offline-download'),install=page.locator('#pwa-install'),status=page.locator('#offline-status');
  await expect(page.locator('#pwa-install-help')).toContainText('Share');
  await expect(page.locator('#offline-size')).toContainText('1.09 GB');
  await expect(download).toBeEnabled();
  assert.equal(await page.evaluate(()=>downloads),0);
  for(const [width,height] of [[320,568],[390,844],[844,390],[1366,768]]){
    await page.setViewportSize({width,height});
    assert.ok(await page.locator('#offline-settings').evaluate(panel=>{
      const rect=panel.getBoundingClientRect();
      return rect.left>=0&&rect.right<=innerWidth&&panel.scrollWidth<=panel.clientWidth&&panel.querySelector('#offline-download').offsetHeight>=44;
    }),'panel fits '+width);
    await page.locator('#offline-settings').screenshot({path:path.join(output,'install-'+width+'.png')});
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true});
    event.prompt=async()=>{};event.userChoice=Promise.resolve({outcome:'dismissed'});
    dispatchEvent(event);
  });
  await expect(install).toBeVisible();await install.click();
  assert.equal(await page.evaluate(()=>downloads),0);
  await page.evaluate(()=>dispatchEvent(new Event('appinstalled')));
  await expect(install).toBeHidden();
  await expect(page.locator('#pwa-install-help')).toContainText('is installed');
  assert.equal(await page.evaluate(()=>downloads),1);
  await page.evaluate(()=>report({phase:'downloading',games:['sample'],completedBytes:50,totalBytes:100}));
  await expect(status).toContainText('50%');
  await page.evaluate(()=>report({phase:'ready',games:['sample'],completedBytes:100,totalBytes:100}));
  await expect(download).toHaveText('Resume download');
  assert.ok(!await page.evaluate(()=>BennyOfflineGames.has('sample')));
  await page.evaluate(()=>{window.repaired=true;});
  await download.click();
  await page.evaluate(()=>report({phase:'ready',games:['sample'],completedBytes:1087132828,totalBytes:1087132828}));
  await expect(status).toHaveText('Ready offline');
  assert.ok(await page.evaluate(()=>BennyOfflineGames.has('sample')));
  await expect(download).toHaveText('Check for updates');
  await page.locator('#offline-settings').screenshot({path:path.join(output,'installed.png')});
  assert.deepEqual(errors,[]);
  console.log('PASS 4 panel widths, mobile install instructions, preview, dismissal, installation, progress, worker failure and retry.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await browser?.close();
  process.chdir(os.tmpdir());
  if(output!==work&&fs.readdirSync(work).length===0)fs.rmdirSync(work);
});
