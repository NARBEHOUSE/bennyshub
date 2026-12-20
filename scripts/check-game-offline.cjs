// Games offline, end to end, headless: download the whole library through the Hub (this repo, with every game repo in
// ../GAMES/<repo>; run `node .github/publish.cjs --list` in each game repo first so each has its offline.json), then
// stop the server and open every game on its own, through an old address and inside the Hub, with nothing to fetch.
//   node scripts/check-game-offline.cjs [/<repo>/,...]
// Problems that also happen online (missing optional sounds, a game's own errors) are reported too: compare first.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const { chromium } = require('@playwright/test');
const PORT = 4175, ORIGIN = 'http://127.0.0.1:' + PORT;
const HUB = require('path').resolve(__dirname, '..');
const games = JSON.parse(fs.readFileSync(HUB + '/apps/games/games.json', 'utf8')).games.filter(g => g.path.startsWith('/') && !g.onlineOnly);
const only = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const server = spawn(process.execPath, [HUB + '/scripts/serve-local.cjs', String(PORT)], { stdio: 'ignore' });
  await wait(1200);
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(ORIGIN + '/bennyshub/', { waitUntil: 'load' });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1000); }
  await page.evaluate(() => {
    window.__status = null;
    navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'HUB_OFFLINE_STATUS') window.__status = e.data; });
    navigator.serviceWorker.controller.postMessage({ type: 'HUB_DOWNLOAD_OFFLINE' });
  });
  const started = Date.now(); let s;
  for (;;) {
    await page.waitForTimeout(2000);
    s = await page.evaluate(() => window.__status);
    if (s && (s.phase === 'ready' || s.phase === 'paused')) break;
    if (Date.now() - started > 15 * 60e3) { console.log('TIMEOUT', JSON.stringify(s)); break; }
  }
  console.log('download:', s.phase, s.completed + '/' + s.total, 'files', (s.totalBytes / 1048576).toFixed(0) + ' MB', 'games:', (s.games || []).length, s.error || '', Math.round((Date.now() - started) / 1000) + ' s');
  // pwa.js registers each game's worker when it hears the status; wait for all of them to activate.
  for (let i = 0; i < 30; i++) {
    const active = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).filter(r => r.active).length);
    if (active >= games.length + 1) break;
    await page.waitForTimeout(1000);
  }
  const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => new URL(r.scope).pathname + (r.active ? '' : ' (not active)')));
  console.log('workers:', scopes.length, scopes.filter(x => x.includes('not active')).join(' '));
  const missing = games.filter(g => !scopes.includes(g.path));
  if (missing.length) console.log('NO WORKER FOR:', missing.map(g => g.path).join(' '));

  server.kill(); await wait(800);
  const probe = async (url, viaHub) => {
    const issues = new Set();
    const p = viaHub ? page : await ctx.newPage();
    const onResp = r => { if (r.status() >= 400) issues.add(r.status() + ' ' + new URL(r.url()).pathname); };
    const onFail = r => { if (!/ERR_ABORTED/.test(r.failure()?.errorText || '')) issues.add('FAILED ' + new URL(r.url()).pathname + ' ' + r.failure()?.errorText); };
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
      } else { await p.goto(ORIGIN + url, { waitUntil: 'load', timeout: 20000 }); frame = p.mainFrame(); }
      await p.waitForTimeout(1500);
      scanner = await frame.evaluate(() => typeof window.NarbeScanManager !== 'undefined').catch(() => false);
      at = new URL(frame.url()).pathname;
    } catch (e) { issues.add('ERROR ' + String(e.message).split('\n')[0].slice(0, 120)); }
    p.off('response', onResp); p.off('requestfailed', onFail); p.off('pageerror', onErr);
    if (!viaHub) await p.close();
    return { issues: [...issues], scanner, at };
  };
  let bad = 0;
  const targets = games.map(g => g.path).concat(['/robot-pickleball/original/']).filter(p => !only || only.has(p));
  for (const path of targets) {
    const r = await probe(path, false);
    if (r.issues.length || !r.scanner) { bad++; console.log('OWN ' + path + (r.scanner ? '' : '  NO SCANNER') + '\n   ' + r.issues.join('\n   ')); }
  }
  // Old addresses forward to the new ones, offline too.
  for (const old of ['/bennyshub/apps/games/NARBEMAGICBUTTON/index.html', '/bennyshub/apps/games/BENNYSDICE/index.html', '/bennyshub/apps/games/PICKLEBALLRALLY/index.html']) {
    const r = await probe(old, false);
    console.log('old address', old, '->', r.at, r.scanner ? 'scanner ok' : 'NO SCANNER', r.issues.join(' | '));
  }
  // Inside the hub (the hub page itself now comes from its own worker).
  await page.goto(ORIGIN + '/bennyshub/', { waitUntil: 'load' }); await page.waitForTimeout(1200);
  for (const path of targets.filter(p => p !== '/robot-pickleball/original/')) {
    const r = await probe(path, true);
    if (r.issues.length || !r.scanner) { bad++; console.log('HUB ' + path + (r.scanner ? '' : '  NO SCANNER') + '\n   ' + r.issues.join('\n   ')); }
  }
  console.log('offline problems:', bad, 'of', targets.length * 2 - 1, 'opens');
  // With the browser told it is offline, an unsaved game is refused with speech instead of an error page.
  await ctx.setOffline(true);
  const refused = await page.evaluate(() => { window.BennyOfflineGames.delete('magic-button'); let said = ''; const old = window.speak; window.speak = t => { said = t; }; window.showIframe('/magic-button/', ''); window.speak = old; return said; });
  console.log('unsaved game offline says:', JSON.stringify(refused));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
