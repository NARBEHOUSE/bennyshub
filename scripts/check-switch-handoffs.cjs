'use strict';
// Run through check-switch-only.cjs --handoffs [catalog IDs]. Exercises the same
// warning paths as the PC catalog on the web, including Companion-only tools.
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');

const fixtures = {
  accessiblesmithsoniantour:first, bennysballista:first, bennysmatchymatch:first,
  bennyspeggle:first, bennyswordjumble:first, elouiseswordsearch:first,
  triviamaster:first, pickleballrally:first, bennysshownsound:first,
  narbepetpals:rest, narbeminigolf:rest, chasingrainbows:rest,
  narbeswitchstories:series, narbecolorsplash:series,
  'rtc-lite':tools, streaming:tools, phraseboard:tools, dayhub:tools
};
exports.ids = Object.keys(fixtures);
exports.check = async ({page,frame,app,deny}) => {
  const id = app.id;
  const routes = [];
  // Keep editor navigation from replacing the tested page. An HTTP 204 leaves
  // the document in place; the catalog runner blocks outbound traffic too.
  await page.route('**/*', route=>{
    if (!route.request().isNavigationRequest()) return route.fallback();
    routes.push(route.request().url());
    return route.fulfill({status:204});
  });
  await page.evaluate(()=>{
    window.gameFrame = document.getElementById('app-iframe').contentWindow;
    addEventListener('message', e=>{
      if (e.source===gameFrame && e.data?.type==='p3gl-test-done') switchProbe.blocked.push('editor return');
    });
    const input = gameFrame.HTMLInputElement.prototype;
    const focus = input.focus;
    input.focus = function(...args){
      if (window.confirming && this.id==='castleFileURL') {switchProbe.blocked.push('URL entry');return;}
      return focus.apply(this,args);
    };
  });
  const run = code=>page.evaluate(code);
  const until = async code=>{
    try { await page.waitForFunction(code); }
    catch(e){throw Error('Did not reach '+code+': '+e.message);}
  };
  const key = async code=>{
    await page.keyboard.press(code==='Return'?'Enter':code,{delay:40});
    await wait(145);
  };
  const action = cmd=>typeof cmd==='function'?cmd():run(cmd+';void 0');
  const marker = 'gameFrame.document.querySelector("[data-switch-handoff]")';
  const launches = async()=>[...routes,...await run('[...switchProbe.blocked,...gameFrame.switchProbe.blocked]')];
  const checks = new Set();
  const checkDialog = async ({open,cancel,confirm,closed,kind,expected})=>{
    assert(!checks.has(kind),'duplicate check '+kind);
    checks.add(kind);
    routes.length=0;
    await run('switchProbe.blocked.length=gameFrame.switchProbe.blocked.length=0');
    for (const how of ['Cancel','Escape','Confirm']){
      try{
        await wait(260);
        await run('gameFrame.switchProbe.announcements.length=0');
        await action(open);
        await until('!!'+marker);
        await wait(220);
        assert.deepEqual(await launches(),[],'Launched before confirmation');
        const words=await run('gameFrame.switchProbe.announcements');
        assert(words.some(s=>/scan|switch/i.test(s) && /help|assistance/i.test(s)),
          'Missing spoken warning '+JSON.stringify(words));
        await deny(page,frame,['Tab','Shift+Tab','ArrowDown']);
        if (how==='Confirm'){
          await run('window.confirming=true');
          try{
            await action(confirm);
            for (let i=0;i<65 && !(await launches()).length;i++) await wait(100);
            await wait(170);
            const hits = await launches();
            assert.equal(hits.length,1,'Expected one launch, saw '+JSON.stringify(hits));
            if (expected) assert.match(hits[0],expected);
            console.log('PASS',id,kind,'Cancel, Escape and one intercepted launch');
          }finally{await run('window.confirming=false');}
        }else{
          if(how==='Cancel')await action(cancel);else await key('Escape');
          await until('!'+marker+' && !!('+closed+')');
          assert.deepEqual(await launches(),[],'Unexpected external action');
        }
      }catch(e){throw Error(kind+' ('+how+'): '+e.message);}
    }
  };
  await fixtures[id]({id,run,until,key,checkDialog});
  assert(checks.size,'Missing warning test for '+id);
};


async function tools({id,run,until,key,checkDialog}){
  const query = selector=>'gameFrame.document.querySelector('+JSON.stringify(selector)+')';
  const click = selector=>query(selector)+'.click()';
  const warning = '[data-switch-handoff]';
  let scan='Space', select='Return';
  const check = (kind, open, label, expected, closed='true')=>checkDialog({
    kind, open:async()=>{
      await run(open+';void 0');
      await until('!!'+query(warning));
      if(scan==='ArrowLeft') assert.match(await run(query(warning)+'.textContent'), /switches to Space and Enter/);
      const info = await run(`(() => {
        const box = ${query(warning)};
        const body = box.querySelector('#handoffMessage,#setupMessage,#editor-warning,.warning-message');
        return {buttons:Array.from(box.querySelectorAll('button'),b=>b.textContent.trim()),
          visible:!!body?.getClientRects().length,
          read:gameFrame.switchProbe.announcements.some(s=>s.includes(body?.textContent.trim()))};
      })()`);
      assert.deepEqual(info,{buttons:['Cancel',label],visible:true,read:true},'Expected visible, fully spoken warning with Cancel first');
    },
    cancel:async()=>{
      await key(scan);
      await until('!!'+query(warning+' button:first-child:is(.scan-highlight,.highlighted,.modal-highlight)'));
      await key(select);
    },
    confirm:click(warning+' button:last-child'),
    expected, closed
  });
  if(id==='dayhub'){
    await run(click('#btnSettings'));
    await until('!!'+query('#settingsOverlay.open'));
    await key('Space');
    await until('!!'+query('#settingsCloseBtn.highlighted'));
    await key('Return');
    await until('!'+query('#settingsOverlay.open'));
    await run(click('#btnSettings'));
    await check('Day Hub Companion settings',click('#settingsSaveCalendarBtn'),
      'Open Companion',/^OPEN_OPTIONS$/,'!!'+query('#settingsOverlay.open #settingsSaveCalendarBtn.highlighted'));
  }
  if(id==='streaming'){
    await run(click('#btn-settings'));
    await check('Streaming editor',click('[onclick="openEditorConfirm()"]'),'Open Editor',/window/);
    // A v1 player can handle letters but loses a pair containing an arrow.
    scan='ArrowLeft';select='ArrowRight';
    await run(`{
      gameFrame.BennyExtension.state.capabilities=['streaming','switch-input-v1'];
      const prefs=JSON.parse(gameFrame.localStorage.getItem('narbe-scan-settings')||'{}');
      prefs.switchBindings={version:1,scan:{type:'key',code:'ArrowLeft'},select:{type:'key',code:'ArrowRight'}};
      gameFrame.localStorage.setItem('narbe-scan-settings',JSON.stringify(prefs));
      gameFrame.NarbeScanManager.reload();
    } void 0`);
    await check('Older Companion player',
      "gameFrame.launchContent('https://www.youtube.com/watch?v=12345678901','Test video')",
      'Open Player',/^OPEN_STREAM$/);
  }
  if(id==='phraseboard'){
    await until('!!'+query('#editBoard'));
    await check('Create Board',"gameFrame.showWarningModal('create')",'Open Editor',/window/);
    await check('Load Board',"gameFrame.showWarningModal('load')",'Choose File',/^file$/);
    await check('Edit this board',click('#editBoard'),'Open Editor',/phrase-editor\.html/);
  }
  if(id==='rtc-lite'){
    // Isolate the permission decision from all model, speech recognition and
    // microphone access. Neither Cancel nor Escape may begin a capture.
    await run(`gameFrame.navigator.permissions.query=async()=>({state:'prompt'});
      gameFrame.RtcSpeech.prototype.start=function(){
        window.askMic=()=>this.confirmMicrophone().then(ok=>{
          if(ok)switchProbe.blocked.push('microphone');
        });
        return Promise.resolve(false);
      }; ${click('#continueButton')};void 0`);
    await until('!!window.askMic');
    await check('RTC Lite microphone','askMic()','Request Microphone',/^microphone$/,'!'+query('#boardScreen')+'.hidden');
    for(const name of ['settingsButton','memoryPage','helpButton']){
      await until('!!'+query('#'+name)+'?.getClientRects().length');
      await run(click('#'+name));
    }
    await check('NARBE Foundation website',click('#openHelp'),'Open Website',/window/,'!'+query('#helpScreen')+'.hidden');
  }
}

async function first({id, run, until, checkDialog}) {
    const el = selector => `gameFrame.document.querySelector(${JSON.stringify(selector)})`;
    const click = selector => `${el(selector)}.click()`;
    const action = name => `[data-action="${name}"]`;
    const labelled = (selector, label) =>
        `Array.from(gameFrame.document.querySelectorAll(${JSON.stringify(selector)})).find(node=>node.textContent.trim()===${JSON.stringify(label)})`;
    const press = async selector => {
        await until(`!!${el(selector)}?.getClientRects().length`);
        await run(click(selector));
    };
    const dialog = (kind, open, cancel, confirm, returned) => checkDialog({
        kind, open, cancel, confirm,
        closed: `!${el('[data-switch-handoff]')} && !!(${returned})`
    });

    if (id === 'accessiblesmithsoniantour') {
        await press(action('info'));
        await press(action('credits'));
        for (const [name, label] of [['original', 'Anthony’s GitHub profile'], ['open', 'Smithsonian Open Access']]) {
            await dialog(label, click(action(name)), click(action('back')), async () => {
                // The museum enables Open only after the full warning finishes.
                await press(action('confirm') + ':enabled');
            }, el(action(name)));
        }
    }

    if (id === 'bennysballista') {
        const option = text => labelled('#panelList .choice strong', text);
        const choose = text => `${option(text)}.closest('button').click()`;
        await until(`!!${option('Settings')}`);
        await run(choose('Settings'));
        await dialog('Castle Workshop', choose('Castle Workshop'), choose('Cancel'),
            choose('Open Castle Workshop'), option('Castle Workshop'));
        await run(choose('Back'));
        await run(choose('Play Game'));

        // Supply a temporary in-memory castle to exercise Export without
        // importing a real file or writing anything to the player's library.
        await run(`(() => {
            const courses = gameFrame.RT.courses;
            const previous = courses.list;
            courses.list = () => [{id:'qa', level:courses.validate({name:'Test castle',layers:[['K','KK']]})}];
            try { ${choose('My Castles')}; ${choose('Test castle')}; }
            finally { courses.list = previous; }
        })()`);
        await dialog('Castle JSON download', choose('Export JSON'), choose('Cancel'),
            choose('Download JSON'), option('Export JSON'));
        await run(choose('Back'));
        await run(choose('Import castles'));
        await until(`!!${el('#castleFileForm')}?.getClientRects().length`);
        for (const [name, open] of [
            ['Castle JSON file picker', click('#castleFilePick')],
            ['Castle link entry', `${el('#castleFileURL')}.focus()`]
        ]) {
            await dialog(name, open, click('#castleFileCancel'), click('#castleFileConfirm'),
                `${el('#castleFileForm')}.getClientRects().length`);
        }
        await press('#castleFileClose');
    }

    if (id === 'bennysmatchymatch') {
        const button = text => labelled('.menu-button', text);
        const choose = text => `${button(text)}.click()`;
        await until(`!!${button('Load Custom Game')}`);
        await dialog('Matchy Match folder picker', choose('Load Custom Game'), choose('Cancel'),
            choose('Select Folder'), button('Load Custom Game'));
        await run(choose('Settings'));
        await dialog('Matchy Match editor', choose('Open Editor'), choose('Cancel'),
            choose('Open Matchy Match Editor'), button('Open Editor'));
    }

    if (id === 'bennyspeggle') {
        await until("gameFrame.P3?.ui?.screen === 'title'");
        for (const [name, screen, returning] of [
            ['Campaign file picker','loadWarn',false],
            ['Campaign editor','editorWarn',false],
            ['Return from campaign test','editorWarn',true]
        ]) {
            const buttons = 'gameFrame.document.querySelectorAll("#overlay .mi")';
            await dialog(name,
                `gameFrame.P3.ui.setScreen('${screen}', {push:true, returning:${returning}})`,
                `${buttons}[0].click()`, `${buttons}[1].click()`, "gameFrame.P3.ui.screen === 'title'");
        }
    }

    if (id === 'bennyswordjumble' || id === 'elouiseswordsearch') {
        const jumble = id === 'bennyswordjumble';
        const editor = jumble ? '#menu-list #editor' : '[onclick="game.openEditor()"]';
        const picker = jumble ? '#menu-list #import' : '[onclick="game.uploadCustomFile()"]';
        const options = jumble ? '#menu-list #settings' : '[onclick="game.showSettingsMenu()"]';
        await until(`!!${el(options)}`);
        if (!jumble) await press(options);
        const check = (label, selector) => dialog(label, click(selector), click('#warning-cancel'),
            click('#warning-proceed'), el(selector));
        await check(jumble ? 'Word Jumble editor' : 'Word Search editor', editor);
        if (jumble) await press(options);
        await check(jumble ? 'Word Jumble file picker' : 'Word Search file picker', picker);
    }

    if (id === 'triviamaster') {
        await press('#main-menu ' + action('settings'));
        await dialog('Trivia editor', click(action('open-editor-confirm')), click(action('cancel-editor')),
            click(action('open-editor')), el('#settings-screen.active'));
        await press(action('settings-back'));
        await press(action('select-game'));
        await until(`!!${el('#header-load-file-btn')}?.getClientRects().length`);
        await dialog('Trivia quiz file picker', click('#header-load-file-btn'), click(action('cancel-load-game')),
            click(action('proceed-load-game')), el('#game-selection.active'));
    }

    if (id === 'pickleballrally') {
        await until(`!!(${el('#action-about')} || ${el('#action-original')})`);
        if (await run(`!!${el('#action-about')}`)) {
            await press('#action-about');
            await press('#action-credits');
        }
        await dialog('Original Pickleball Rally', click('#action-original'), click('#action-cancel'),
            click('#action-confirm'), el('#action-original'));
    }

    if (id === 'bennysshownsound') {
        const scenes = 'gameFrame.__shownSoundGame?.scene';
        const list = scene => `${scenes}?.getScene('${scene}Scene')?.${scene === 'Wheel' ? 'pauseList' : 'list'}`;
        const ready = (scene, value) => `${scenes}?.isActive('${scene}Scene') &&
            ${list(scene)}?.options?.some(item=>item.value==='${value}')`;
        const choose = (scene, value) => `(() => {
            const menu = ${list(scene)};
            menu.index = menu.options.findIndex(item=>item.value==='${value}');
            menu._draw();
            menu.select();
        })()`;
        await until(ready('Title', 'settings'));
        await run(choose('Title','settings'));
        await until(ready('Settings', 'editor'));
        const checkEditor = scene => dialog('Wheel editor from ' + scene, choose(scene,'editor'),
            choose(scene,'editor-cancel'), choose(scene,'editor-go'), ready(scene,'editor'));
        await checkEditor('Settings');
        await until(ready('Settings', 'editor'));
        await run(`${scenes}.getScene('SettingsScene').scene.start('WheelScene', {categoryIndex:0});void 0`);
        await until(`${scenes}.isActive('WheelScene') && ${scenes}.getScene('WheelScene').state_==='idle'`);
        await run(`${scenes}.getScene('WheelScene').openPause();void 0`);
        await run(choose('Wheel','settings'));
        await until(ready('Wheel', 'editor'));
        await checkEditor('Wheel');
    }
}


async function rest({id, run, until, key, checkDialog}) {
  const find = (selector, text) =>
    `[...gameFrame.document.querySelectorAll(${JSON.stringify(selector)})].find(el => el.offsetWidth && el.textContent.includes(${JSON.stringify(text)}))`;
  const click = async (selector, text) => {
    const target = find(selector, text);
    await until(`!!(${target})`);
    // Chasing Rainbows rejects ghost taps for 380 ms after a card opens.
    if (id === 'chasingrainbows') await new Promise(resolve => setTimeout(resolve, 420));
    await run(`${target}.click()`);
  };
  const dialog = (kind, open, closed, selector, label) => {
    const items = '[data-switch-handoff] ' + selector;
    return checkDialog({
      kind,
      open:async () => {
        await open();
        await until(`(() => {
          const rows = gameFrame.document.querySelectorAll(${JSON.stringify(items)});
          return rows.length === 2 && rows[0].textContent.includes('Cancel') &&
            rows[1].textContent.includes(${JSON.stringify(label)});
        })()`);
      },
      cancel:async () => {
        await key('Space');
        await until(`gameFrame.document.querySelector(${JSON.stringify(items)})?.matches('.focused,.is-scan')`);
        await key('Return');
      },
      confirm:() => click(items, label),
      closed:`!gameFrame.document.querySelector('[data-switch-handoff]') && (${closed})`
    });
  };

  if (id === 'narbeminigolf') {
    const golf = label => click('#overlayMenu .menuItem', label);
    await dialog('course creator', () => golf('Course Creator'),
      "gameFrame.MG.ui.screen === 'title'", '#overlayMenu .menuItem', 'Open Course Creator');
    await golf('Play Golf');
    await golf('Casual');
    await dialog('custom course file', () => golf('Load Custom Course'),
      "gameFrame.MG.ui.screen === 'course'", '#overlayMenu .menuItem', 'Choose a File');
  }

  if (id === 'chasingrainbows') {
    const menu = label => click('#menu .item', label);
    await menu('Credits');
    await dialog('creator website', () => menu('Inclusive Imagination'),
      "gameFrame.CRApp.__dbg().screen === 'credits'", '#menu .item', 'Open Inclusive Imagination website');
  }

  if (id === 'narbepetpals') {
    const menu = "!gameFrame.document.querySelector('#screen-menu').hidden";
    const list = '#load-list button';
    await dialog('load pet file', () => click('#menu-list button', 'Load a Saved Game'),
      menu, list, 'Choose a save file');
    await dialog('retry pet file', () => run("gameFrame.readSaveText('invalid json')"),
      menu, list, 'Choose a save file');
    // Supply a test pet through the same setup function as the name picker.
    await run("gameFrame.finishSetup('Biscuit')");
    await click('#pause-btn', 'Pause');
    await dialog('save pet file', () => click('#pause-list button', 'Save Game to This Device'),
      "!gameFrame.document.querySelector('#screen-pause').hidden",
      list, 'Save the file');
  }
}


async function series({ id, run, until, checkDialog }) {
    if (id === 'narbeswitchstories') {
        await until("gameFrame.document.querySelector('#nss')?.dataset.screen === 'home'");
        await run(`gameFrame.NSS.Settings.set('readAloud','off');
            gameFrame.NSS.Settings.set('look','book');
            gameFrame.NSS.Game.openStory('froggy-family-goes-to-cape-cod'); true`);
        await until("gameFrame.NSS.Story.stats().state === 'waiting' && !!gameFrame.document.querySelector('.nss-credits a')");
        await checkDialog({
            kind: 'Story credits',
            open: "gameFrame.document.querySelector('.nss-credits a').click()",
            cancel: "gameFrame.NSS.UI.scannables().find(item => item.id === 'credit:cancel').el.click()",
            confirm: async () => {
                // Open Website only joins the scan after the warning finishes.
                await until("gameFrame.NSS.UI.scannables().length === 2");
                assert.deepEqual(await run("gameFrame.NSS.UI.scannables().map(i => i.id)"), ['credit:cancel', 'credit:open']);
                await run("gameFrame.NSS.UI.scannables()[1].el.click(); true");
            },
            closed: "!gameFrame.document.querySelector('[data-switch-handoff]') && gameFrame.NSS.UI.current() === 'story' && gameFrame.NSS.Story.stats().state === 'waiting'"
        });
        return;
    }

    if (id !== 'narbecolorsplash') return;
    await until("gameFrame.NCS?.UI?.current() === 'shelf'");
    const click = item => `gameFrame.NCS.UI.scannables().find(item => item.id === '${item}').el.click()`;
    const checkColor = (kind, item, screen) => checkDialog({
        kind,
        open: async () => {
            await run(click(item) + '; true');
            assert.deepEqual(await run("gameFrame.NCS.UI.scannables().map(i => i.id)"), ['dlg:safe', 'dlg:go']);
        },
        cancel: click('dlg:safe'),
        confirm: click('dlg:go'),
        closed: `!gameFrame.document.querySelector('[data-switch-handoff]') && gameFrame.NCS.UI.current() === '${screen}'`
    });

    await run(`(async () => {
        gameFrame.NCS.Settings.set('motion', 'off');
        const game = gameFrame.NCS.Game;
        await game.openPage('winter-holidays', 'snowman-night', {fresh:true, mode:'color', turn:'none'});
        for (let n = 0; n < game.stepsTotal() && !game.G.finished; n++) game.colorNext();
        return true;
    })()`);
    await until("gameFrame.NCS.UI.current() === 'finish'");
    await checkColor('Save Picture', 'finish:save', 'finish');
    await until("!gameFrame.document.querySelector('.ncs-save-pic').hasAttribute('aria-busy')");
    await run(click('finish:shelf') + '; true');
    await until("gameFrame.NCS.UI.current() === 'shelf'");
    await run("gameFrame.NCS.UI.show('settings'); true");
    await checkColor('Export Progress', 'set:export', 'settings');
    await checkColor('Import Progress', 'set:import', 'settings');
    await checkColor('Page Maker', 'set:maker', 'settings');
}
