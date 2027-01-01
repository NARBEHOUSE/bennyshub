// Exercise the real Hub scanners. Intercept platform effects and serve only local fixtures.
const {chromium, expect} = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:48627';
const hub = origin + '/bennyshub/';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function serve(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin || !url.href.startsWith(hub)) return route.abort();
  const relative = decodeURIComponent(url.pathname.slice('/bennyshub/'.length));
  const file = path.resolve(root, relative || 'index.html');
  if (!file.startsWith(root + path.sep) || !/\.(html|js|json|css|svg|png|webmanifest|webp|jpg|woff2)$/i.test(file) ||
      !fs.existsSync(file)) return route.fulfill({status:404, body:''});
  return route.fulfill({path:file});
}
function intercept() {
  if (window !== top) return;
  window.calls = {links:[], opens:[], settings:0, exit:0, picker:0, permission:0, speech:[]};
  window.open = (...args) => { calls.opens.push(args); return null; };
  window.close = () => { calls.exit++; };
  // Observe native link behavior after application listeners and stop navigation.
  addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (a) { calls.links.push([a.href, e.defaultPrevented]); e.preventDefault(); }
  });
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file') { calls.picker++; return; }
    return click.call(this);
  };
  Object.defineProperty(navigator.mediaDevices, 'enumerateDevices', {value:async () => []});
  Object.defineProperty(navigator.mediaDevices, 'selectAudioOutput', {value:async () => {
    calls.permission++;
    throw new DOMException('Simulated cancellation', 'AbortError');
  }});
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {value:async () => {
    throw new Error('Unexpected microphone request');
  }});
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  Object.defineProperty(window, 'speechSynthesis', {value:{
    getVoices:() => [{name:'Test', lang:'en-US', voiceURI:'local'}],
    cancel(){}, addEventListener(){}, removeEventListener(){},
    speak(u) { calls.speech.push(u.text); u.onstart?.(); setTimeout(() => u.onend?.(), 40); }
  }});
}
async function tap(page, key) {
  await sleep(90);
  await page.keyboard.press(key);
}
async function advance(page, selector, target) {
  const surface = page.locator(selector);
  for (let i=0; i<16; i++) {
    if (await surface.getAttribute('data-selected') === target) return;
    await tap(page, 'Space');
  }
  assert.fail('Scan could not reach ' + target);
}
async function checkNative(page) {
  await page.locator('#mini-footer .mini-footer-bar').click();
  for (const selector of ['.mini-footer-links a', '#mini-footer a', '.developer-credit a',
                          '.foundation-banner a', '#newsletter-callout a']) {
    const link = page.locator(selector).first();
    const href = await link.evaluate(a => a.href);
    await link.click();
    assert.deepEqual(await page.evaluate(() => calls.links.at(-1)), [href, false]);
    await expect(page.locator('#exit-modal')).toBeHidden();
  }
  await page.locator('.mini-footer-links a').first().focus();
  await tap(page, 'Enter');
  assert.equal(await page.evaluate(() => calls.links.length), 5, 'Select must not activate a pointer-only link');
  await page.locator('#mini-footer .mini-footer-bar').click();
  await page.locator('#hub-settings > summary').click();
  assert.equal(await page.evaluate(() => getFocusables().length), 0);
  await page.locator('#extension-store').click();
  assert.equal(await page.evaluate(() => calls.links.at(-1)[1]), false);
  await page.locator('#companion-tutorial summary').click();
  await expect(page.locator('#companion-tutorial iframe')).toHaveCount(1);
  await page.locator('#companion-tutorial summary').click();
  await expect(page.locator('#companion-tutorial iframe')).toHaveCount(0);
  await page.locator('#extension-settings').click();
  await expect(page.locator('#extension-settings-error')).toContainText('Use Companion setup');
  await page.evaluate(() => {
    BennyExtension.state.connected = true;
    BennyExtension.request = async action => { if (action === 'OPEN_OPTIONS') calls.settings++; };
  });
  await page.locator('#extension-settings').click();
  assert.equal(await page.evaluate(() => calls.settings), 1);
  await page.locator('#extension-setup').click();
  await page.locator('#personal-data').click();
  await tap(page, 'Enter');
  assert.deepEqual(await page.evaluate(() => calls.opens), [
    ['extension-setup.html', '_blank', 'noopener'], ['data-settings.html', '_blank', 'noopener']
  ]);
  await expect(page.locator('#exit-modal')).toBeHidden();
  await expect(page.locator('#hub-settings')).not.toHaveAttribute('open', '');
  await page.waitForFunction(() => hubMenuOwnsScan());
  console.log('PASS ordinary links, tutorial, disconnected and connected setup controls');
}
async function warned(page, id) {
  const text = await page.locator('#' + id).innerText();
  assert.match(text, /switch scanning stops/i);
  assert.match(text, /need help to return/i);
  await expect.poll(() => page.evaluate(() => calls.speech.at(-1))).toBe(text);
}
async function checkExit(page) {
  const modal = page.locator('#exit-modal');
  // Give keyboard focus back to the player after using the native setup panel.
  await page.locator('#screen-home').focus();
  await advance(page, '#screen-home', 'hub-exit');
  await tap(page, 'Enter');
  await expect(modal).toBeVisible();
  await warned(page, 'exit-modal-text');
  assert.deepEqual(await page.evaluate(() => menuItems().map(menuId)), ['exit-cancel','exit-confirm']);
  await expect(page.locator('#exit-cancel')).toBeFocused();
  await tap(page, 'Enter');
  await expect(modal).toBeHidden();
  await page.waitForFunction(() => currentScreen === 'home' && hubMenuOwnsScan());
  for (const back of ['Escape','Backspace']) {
    await page.locator('#hub-exit').click();
    await expect(modal).toBeVisible();
    await tap(page, back);
    await expect(modal).toBeHidden();
  }
  assert.equal(await page.evaluate(() => calls.exit), 0);
  await page.locator('#hub-exit').click();
  await tap(page, 'Space');
  await expect(page.locator('#exit-confirm')).toBeFocused();
  await tap(page, 'Enter');
  await expect(page.locator('#exit-cancel')).toHaveText('Back to Hub');
  assert.equal(await page.evaluate(() => calls.exit), 1);
  await page.locator('#exit-cancel').click();
  console.log('PASS scanned Exit, speech with menu speech off, Cancel, Escape, Back and intercepted confirmation');
}
async function checkAuto(page) {
  await page.evaluate(() => {
    NarbeScanManager.updateSettings({autoScan:true, scanSpeedIndex:0, parking:'off'});
  });
  await page.locator('.developer-credit a').click();
  assert.equal(await page.evaluate(() => calls.links.at(-1)[1]), false);
  await expect(page.locator('#exit-modal')).toBeHidden();
  await page.waitForFunction(() => document.activeElement.id === 'hub-exit');
  await tap(page, 'Enter');
  await expect(page.locator('#exit-cancel')).toBeFocused();
  await warned(page, 'exit-modal-text');
  await tap(page, 'Enter');
  await expect(page.locator('#exit-modal')).toBeHidden();
  assert.equal(await page.evaluate(() => calls.exit), 1, 'Auto Scan Cancel cannot close the Hub');
  await page.evaluate(() => NarbeScanManager.updateSettings({autoScan:false}));
  console.log('PASS Auto Scan allows native links and protects Exit with Select alone');
}
async function checkSpeaker(page) {
  await page.locator('button[data-target=settings]').first().click();
  await page.waitForFunction(() => settingsOwnsScan());
  await page.locator('#settings-speaker').click();
  await page.locator('#speaker-mode-toggle').click();
  for (const [launcher, prefix, confirm, effect] of [
    ['speaker-voice-add','speaker-voice-add','continue','picker'],
    ['speaker-find','speaker-permission','allow','permission']
  ]) {
    const dialog = page.locator('#' + prefix + '-dialog');
    const cancel = prefix + '-cancel', proceed = prefix + '-' + confirm;
    await advance(page, '#screen-settings', launcher);
    await tap(page, 'Enter');
    await expect(dialog).toBeVisible();
    await warned(page, prefix + '-warning');
    assert.deepEqual(await page.evaluate(() => settingsItems().map(el => el.id)), [cancel, proceed]);
    await tap(page, 'Space');
    await expect(page.locator('#' + cancel)).toBeFocused();
    await tap(page, 'Enter');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#' + launcher)).toBeFocused();
    for (const back of ['Escape','Backspace']) {
      await page.locator('#' + launcher).click();
      await expect(dialog).toBeVisible();
      await tap(page, back);
      await expect(dialog).toBeHidden();
      await expect(page.locator('#' + launcher)).toBeFocused();
    }
    assert.equal(await page.evaluate(key => calls[key], effect), 0);
    await tap(page, 'Enter');
    await advance(page, '#screen-settings', proceed);
    await tap(page, 'Enter');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#' + launcher)).toBeFocused();
    assert.equal(await page.evaluate(key => calls[key], effect), 1);
    console.log('PASS scanned ' + launcher + ', full speech, cancellation, focus return and intercepted confirmation');
  }
}
async function checkTouch(browser) {
  const context = await browser.newContext({
    viewport:{width:390, height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block'
  });
  await context.route('**/*', serve);
  await context.addInitScript(intercept);
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  await page.goto(hub);
  if (await page.locator('#modal-cancel').isVisible()) await page.locator('#modal-cancel').tap();
  await page.locator('.mini-footer-bar').tap();
  await page.locator('.mini-footer-links a').first().tap();
  assert.deepEqual(await page.evaluate(() => calls.links.map(item => item[1])), [false]);
  await expect(page.locator('#exit-modal')).toBeHidden();
  await page.locator('.mini-footer-bar').tap();
  await page.waitForFunction(() => document.querySelector('.mini-footer-expand').offsetHeight === 0);
  await page.locator('#hub-exit').tap();
  await expect(page.locator('#exit-modal')).toBeVisible();
  await page.locator('#exit-cancel').tap();
  assert.equal(await page.evaluate(() => calls.exit), 0);
  await context.close();
  console.log('PASS phone-sized touch viewport, native footer link and protected Exit');
}
async function checkGate(page) {
  await page.goto(hub + 'apps/tools/dayhub/index.html');
  const gate = page.locator('#companion-required');
  await expect(gate).toBeVisible();
  await gate.locator('summary').click();
  await expect(gate).toHaveAttribute('data-scan-suspended', 'true');
  await page.locator('#gate-setup').click();
  assert.deepEqual(await page.evaluate(() => calls.opens), [[hub + 'extension-setup.html', '_blank', 'noopener,noreferrer']]);
  await tap(page, 'Escape');
  await expect(gate).toHaveAttribute('data-scan-suspended', 'true');
  await tap(page, 'Space');
  await expect(gate).toHaveAttribute('data-scan-suspended', 'false');
  await expect(page.locator('#gate-back')).toBeVisible();
  console.log('PASS Companion gate opens setup directly and resumes scanning after disclosure closes');
}
(async () => {
  const cwd = process.cwd();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'benny-switch-exits-'));
  let browser;
  try {
    process.chdir(dir);
    const executablePath = process.env.HUB_BROWSER_PATH || chromium.executablePath();
    assert.ok(path.isAbsolute(executablePath));
    browser = await chromium.launch({headless:true, executablePath, chromiumSandbox:true});
    const context = await browser.newContext({serviceWorkers:'block', viewport:{width:1280, height:820}});
    await context.route('**/*', serve);
    await context.addInitScript(intercept);
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(hub);
    if (await page.locator('#modal-cancel').isVisible()) await page.locator('#modal-cancel').click();
    await page.evaluate(() => {
      NarbeVoiceManager.updateSettings({ttsEnabled:false});
      NarbeScanManager.updateSettings({autoScan:false, inputSensitivityIndex:0});
    });
    await page.waitForFunction(() => hubMenuOwnsScan());
    await checkNative(page);
    await checkExit(page);
    await checkAuto(page);
    await checkSpeaker(page);
    await checkGate(page);
    await checkTouch(browser);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    process.chdir(cwd);
    fs.rmSync(dir, {recursive:true, force:true});
  }
})().catch(error => { console.error(error); process.exitCode=1; });
