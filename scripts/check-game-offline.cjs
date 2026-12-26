// Games offline, end to end, headless: download the whole library through the Hub (this repo, with every game repo in
// ../GAMES/<repo>; run `node .github/publish.cjs --list` in each game repo first so each has its offline.json), then
// stop the server and open every game on its own, through an old address and inside the Hub, with nothing to fetch.
//   node scripts/check-game-offline.cjs [/<repo>/,...]
// Problems that also happen online (missing optional sounds, a game's own errors) are reported too: compare first.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const PORT = Number(process.env.HUB_TEST_PORT||4175), ORIGIN = 'http://127.0.0.1:' + PORT;
const HUB = require('path').resolve(__dirname, '..');
const games = JSON.parse(fs.readFileSync(HUB + '/apps/games/games.json', 'utf8')).games;
assert.ok(games.length && games.every(g => /^\/[a-z0-9-]+\/$/.test(g.path) && !g.onlineOnly));
const only = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
const wait = ms => new Promise(r => setTimeout(r, ms));

let server,browser;
(async () => {
  const runtime = process.env.HUB_OFFLINE_REPORT_DIR||fs.mkdtempSync(require('path').join(require('os').tmpdir(),'hub-offline-'));
  process.chdir(runtime);
  server = spawn(process.execPath, [HUB + '/scripts/serve-local.cjs', String(PORT)], { cwd:runtime, windowsHide:true, stdio:['ignore','pipe','inherit'] });
  await Promise.race([require('events').once(server.stdout,'data'),require('events').once(server,'exit').then(()=>{throw Error('Local server stopped');})]);
  browser = await chromium.launch({ executablePath:process.env.HUB_BROWSER_PATH||chromium.executablePath(), headless:true,
    args:['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--proxy-server=http://127.0.0.1:9','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext();
  await ctx.route('**/*',route=>new URL(route.request().url()).origin===ORIGIN?route.continue():route.abort('blockedbyclient'));
  const page = await ctx.newPage();
  await page.goto(ORIGIN + '/bennyshub/', { waitUntil: 'load' });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1000); }
  await page.evaluate(() => {
    window.__status=null;
    navigator.serviceWorker.addEventListener('message',e=>{
      if(e.data?.type==='HUB_OFFLINE_STATUS')window.__status=e.data;
    });
  });
  if(await page.locator('#modal-cancel').isVisible())await page.locator('#modal-cancel').click();
  await page.locator('#hub-settings > summary').click();
  await page.locator('#offline-size').waitFor({timeout:45000});
  console.log(await page.locator('#offline-size').innerText());
  assert.equal(await page.evaluate(()=>localStorage.getItem('bennyHubOfflineRequested')),null);
  await page.locator('#offline-download').click();
  const started=Date.now();
  await page.waitForFunction(()=>['ready','paused'].includes(document.querySelector('#offline-settings').dataset.phase),null,{timeout:900000});
  const s=await page.evaluate(()=>window.__status);
  console.log('download:',s.phase,s.completed,s.total,s.totalBytes,'bytes',s.games.length,'games',Math.round((Date.now()-started)/1000),'s');
  assert.equal(await page.locator('#offline-status').innerText(),'Ready offline');
  assert.equal(s.completed,s.total);assert.equal(s.completedBytes,s.totalBytes);
  const scopes=await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).filter(r=>r.active?.state==='activated').map(r=>new URL(r.scope).pathname));
  assert.deepEqual(games.filter(g=>!scopes.includes(g.path)),[]);
  console.log('All',games.length,'workers active. Stopping the origin before first launch.');
  server.kill(); await wait(500); await ctx.setOffline(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#offline-status').textContent.startsWith('Ready offline'),null,{timeout:120000});
  if(await page.locator('#modal-cancel').isVisible())await page.locator('#modal-cancel').click();
  const probe = async (url, viaHub) => {
    const issues = new Set();
    const p = viaHub ? page : await ctx.newPage();
    const onResp = r => { if (r.url().startsWith(ORIGIN) && r.status() >= 400) issues.add(r.status() + ' ' + new URL(r.url()).pathname); };
    const onFail = r => { if (r.url().startsWith(ORIGIN) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) issues.add('FAILED ' + new URL(r.url()).pathname + ' ' + r.failure()?.errorText); };
    const onErr = e => issues.add('PAGEERROR ' + String(e.message).split('\n')[0].slice(0, 120));
    p.on('response', onResp); p.on('requestfailed', onFail); p.on('pageerror', onErr);
    let scanner = false, at = '';
    try {
      let frame;
      if (viaHub) {
        await p.evaluate(path => window.showIframe(path, ''), url);
        await p.waitForTimeout(400);
        frame = await (await p.waitForSelector('iframe#app-iframe', { timeout: 8000 })).contentFrame();
        await frame.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
      } else { await p.goto(ORIGIN + url, { waitUntil: 'load', timeout: 60000 }); frame = p.mainFrame(); }
      await p.waitForTimeout(650);
      scanner = await frame.evaluate(() => typeof window.NarbeScanManager !== 'undefined').catch(() => false);
      at = new URL(frame.url()).pathname;
      assert.ok(at===url||at===url+'index.html'||url.startsWith('/bennyshub/apps/games/'),at+' should open '+url);
      assert.ok(await frame.evaluate(()=>document.body?.innerHTML.length>100&&!!navigator.serviceWorker.controller),'real game page');
    } catch (e) { issues.add('ERROR ' + String(e.message).split('\n')[0].slice(0, 120)); }
    p.off('response', onResp); p.off('requestfailed', onFail); p.off('pageerror', onErr);
    if (!viaHub) await p.close();
    else await page.locator('#iframe-back').click({timeout:4000});
    return { issues: [...issues], scanner, at };
  };
  let bad = 0,checked = 0;
  const targets = games.map(g => g.path).concat(['/robot-pickleball/original/']).filter(p => !only || only.has(p));
  assert.ok(targets.length,'No game matched the selected paths');
  for (const path of targets) {
    const r = await probe(path, false); checked++;
    if (r.issues.length || !r.scanner) { bad++; console.log('OWN ' + path + (r.scanner ? '' : '  NO SCANNER') + '\n   ' + r.issues.join('\n   ')); }
  }
  // Old addresses forward to the new ones, offline too.
  for (const old of ['/bennyshub/apps/games/NARBEMAGICBUTTON/index.html', '/bennyshub/apps/games/BENNYSDICE/index.html', '/bennyshub/apps/games/PICKLEBALLRALLY/index.html']) {
    const r = await probe(old, false);
    console.log('old address', old, '->', r.at, r.scanner ? 'scanner ok' : 'NO SCANNER', r.issues.join(' | '));
  }
  // Reuse the offline Hub we reloaded and dismissed the fullscreen prompt on above.
  for (const path of targets.filter(p => p !== '/robot-pickleball/original/')) {
    const r = await probe(path, true); checked++;
    if (r.issues.length || !r.scanner) { bad++; console.log('HUB ' + path + (r.scanner ? '' : '  NO SCANNER') + '\n   ' + r.issues.join('\n   ')); }
  }
  console.log('offline problems:', bad, 'of', checked, 'opens');
  // With the browser told it is offline, an unsaved game is refused with speech instead of an error page.
  await ctx.setOffline(true);
  const refused = await page.evaluate(() => { window.BennyOfflineGames.delete('magic-button'); let said = ''; const old = window.speak; window.speak = t => { said = t; }; window.showIframe('/magic-button/', ''); window.speak = old; return said; });
  console.log('unsaved game offline says:', JSON.stringify(refused));
  assert.match(refused,/not saved/);
  assert.equal(bad,0);
})().catch(e => { console.error(e); process.exitCode=1; }).finally(async()=>{server?.kill();await browser?.close();});
