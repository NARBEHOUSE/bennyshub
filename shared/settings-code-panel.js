/* Offline Hub settings codes. Reuse the Settings scanner and input guard. */
window.NarbeSettingsCodePanel = (function () {
  'use strict';
  const codec = window.NarbeSettingsCode;
  const word = 'zero one two three four five six seven eight nine'.split(' ');
  const examples = 'Apple Ball Cat Dog Egg Fish Goat Hat Ice Jump Kite Lion Moon Nest Orange Pig Queen Rain Sun Tree Umbrella Van Water X-ray Yellow Zebra'.split(' ');
  const sayKey = ch => word[ch] || ch + ' as in ' + examples[ch.charCodeAt(0) - 65];
  const complete = code => !!code && code.length === codec.lengthFor(code);
  function spoken(code) {
    return code.match(/.{1,2}/g).map(pair => [...pair].map(sayKey).join(', ')).join('. ') + '.';
  }
  const byId = id => document.getElementById(id);
  const label = (button, text) => {
    button.dataset.codeSpeech = text;
    button.setAttribute('aria-label', text);
  };

  function mount({manager, input, active, refresh, announce, readAloud, getDisplay, setDisplay, onApplied, onCancel, entryBack = () => 'My code'}) {
    const panel = byId('code-settings'), back = byId('settings-back');
    const graphics = window.NarbeGraphics, platform = window.NarbePlatform.settings;
    const tile = byId('settings-code'), read = byId('code-read'), entry = byId('code-read-entry');
    const status = byId('code-status'), review = byId('code-read-review');
    let phase = 'home', characters = '', trial = null, lastUp = 0;
    const visible = () => !panel.hidden && active();
    const busy = () => phase === 'trial' || phase === 'saving';
    const held = new Set();
    function snapshot() {
      return {
        scan: {...manager.getSettings(), ...manager.getSwitchPreferences()},
        display: getDisplay(), graphics: graphics.getHub()
      };
    }
    let reviewing = 0, reviewedProfile;
    function update() {
      if (busy() || !active() || (byId('settings-sections').hidden && (panel.hidden || phase !== 'home'))) return;
      let code;
      try { code = codec.encode(snapshot()); } catch { code = ''; }
      byId('code-tile-number').textContent = byId('code-number').textContent = code || 'Unavailable';
      byId('code-scope').textContent = code ? 'Works offline on compatible Hubs.' : 'Check your settings and try again.';
      const message = code ? 'Your settings code is ' + spoken(code) : 'Code unavailable.';
      label(tile, message + ' Select to hear it again or enter a code.');
      label(read, message + ' Select to hear it again.');
    }
    function note(text) {
      status.textContent = text;
      status.hidden = !text;
      if (text) {
        announce(text);
        status.scrollIntoView({block:'nearest'});
      }
    }
    function page(next, message = '', restoreId) {
      reviewing++;
      clearTimeout(trial?.timer);
      trial = null;
      row = null;
      phase = panel.dataset.phase = next;
      for (const name of ['home','entry','review','trial']) {
        byId('code-' + name).hidden = name !== next && !(next === 'saving' && name === 'trial');
      }
      if (next === 'home') characters = '';
      update();
      const destination = next === 'review' ? 'Edit code' : next === 'home' ? 'Settings' : entryBack();
      back.textContent = '← ' + destination;
      back.setAttribute('aria-label', next === 'review' ? destination : 'Back to ' + destination);
      back.hidden = busy();
      byId('code-stop').hidden = next === 'saving';
      status.hidden = true;
      byId('screen-settings').focus({preventScroll:true});
      window.scrollTo(0, 0);
      refresh({fresh:true, capture:true, restoreId});
      note(message);
    }
    function showEntry() {
      byId('code-input').textContent = characters || 'Enter your code';
      label(entry, characters ? 'You entered ' + spoken(characters) + ' Select to hear it again.' : 'Enter your code.');
      entry.disabled = byId('code-key-delete').disabled = !characters;
      byId('code-key-review').disabled = !complete(characters);
      for (const key of byId('code-pad').querySelectorAll('button')) key.disabled = complete(characters);
    }
    function edit() {
      showEntry();
      page('entry');
      announce(characters ? entry.dataset.codeSpeech : 'Choose a row, then a letter or number. Choose Review when you finish.');
    }
    const deleteKey = Symbol('delete');
    function type(value) {
      if (!visible() || phase !== 'entry') return;
      reviewing++;
      const erase = value === deleteKey;
      if (erase) {
        if (!characters) return;
        characters = characters.slice(0, -1);
      } else {
        const candidate = characters + value.toUpperCase();
        if (!/^[a-zA-Z0-9]+$/.test(value) ||
            candidate.length > (codec.lengthFor(candidate) || codec.maxLength)) {
          note('Check the code. Choose Delete to correct a character.');
          return;
        }
        value = value.toUpperCase();
        characters = candidate;
      }
      selectRow(null);
      showEntry();
      status.hidden = true;
      refresh({fresh:true, capture:true, restoreId:complete(characters) ? 'code-key-review' : null});
      if (complete(characters)) {
        announce(spoken(value) + ' Review your settings.');
        return;
      }
      announce(erase ? (characters ? 'Deleted. ' + entry.dataset.codeSpeech : 'Entry cleared.') : spoken(value));
    }
    function requiredChecks({scan}) {
      const current = snapshot().scan, target = scan.switchBindings;
      const changed = role => target[role].code !== current.switchBindings[role].code;
      if (!scan.autoScan && (current.autoScan || changed('scan') || changed('select'))) return ['scan','select'];
      return changed('select') ? ['select'] : [];
    }
    function describe(profile) {
      const {scan, display} = profile, pair = scan.switchBindings;
      const speed = manager.getAvailableSpeeds()[scan.scanSpeedIndex] / 1000;
      const mode = (scan.autoScan ? 'Auto Scan.' : 'Step scanning.') + ' Scan speed ' +
        speed + (speed === 1 ? ' second.' : ' seconds.');
      const press = scan.selectionActivation === 'press';
      const details = [
        mode + ' Scan with ' + input.displayName(pair.scan.code) + '. Select with ' +
          input.displayName(pair.select.code) + (press ? ' when you press down.' : ' when you let go.'),
        'Ignore extra presses for ' + manager.getAvailableSensitivities()[scan.inputSensitivityIndex] +
          ' milliseconds. Games and Tools menus scan ' + (scan.rowScanning ? 'by row, then by item.' : 'by item.'),
        'Highlight ' + display.highlightColor + (display.highlightStyle === 'full' ? ' full cell' : ' outline') + '. Text ' + display.textColor +
          '. Background ' + display.bgTheme + '. Size ' + display.uiSize + '. Graphics ' + profile.graphics + '.'
      ];
      if (scan.autoScan) details.splice(1,0,
        ({off:'Parking off', chosen:'Park when chosen',
          auto:'Auto park after ' + scan.loopsBeforeParking + (scan.loopsBeforeParking === 1 ? ' loop' : ' loops')})[scan.parking] +
        '. Scan brake ' + (scan.spaceBrake ? 'on.' : 'off.') + ' Wait for speech ' + (scan.waitForSpeech ? 'on.' : 'off.'));
      const hold = press ? (scan.pressHoldShortcuts ? 'Hold for shortcuts.' : 'Shortcuts off.') :
        !scan.longPressShortcuts ? 'Taps only.' :
        scan.repeatWhileHeld === 'once' ? 'Hold without repeating.' : 'Hold and repeat.';
      details.splice(-1, 0, press || !scan.longPressShortcuts
        ? hold + ' Aiming and charging ' + (scan.incrementalAimCharge ? 'step by step.' : 'automatic.')
        : hold);
      return details;
    }
    async function preview() {
      if (!visible() || phase !== 'entry' || !complete(characters)) return;
      const request = ++reviewing, code = characters;
      let canonical;
      try { canonical = await platform.resolveSettingsCode(code); }
      catch {
        if (request === reviewing && visible() && phase === 'entry') note('Could not open saved settings. Try again.');
        return;
      }
      if (request !== reviewing || !visible() || phase !== 'entry' || characters !== code) return;
      const profile = codec.decode(canonical);
      if (!profile) {
        note('Check the letters and numbers. Your settings have not changed.');
        return;
      }
      reviewedProfile = canonical;
      reviewed = controlState();
      const details = describe(profile);
      byId('code-preview').textContent = characters;
      byId('code-details').replaceChildren(...details.map(text => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }));
      label(review, 'Read settings. Code ' + spoken(characters) + ' ' + details.join(' '));
      byId('code-check-note').hidden = !requiredChecks(profile).length;
      page('review', '', 'code-cancel');
      const check = requiredChecks(profile).length ? ' You will need to try your buttons before saving.' : '';
      announce('Review your settings. Choose Apply to save them or Cancel to keep your current settings.' + check);
    }

    // Compare the reviewed controls again before committing. Another window
    // can change preferences while someone is trying the new buttons.
    const controlState = () => JSON.stringify(snapshot().scan);
    let reviewed;
    async function save(profile) {
      const code = characters;
      byId('code-try-title').textContent = 'Saving settings…';
      byId('code-try-message').textContent = '';
      page('saving');
      const undo = [];
      function check() {
        if (!visible() || phase !== 'saving' || reviewed !== controlState()) throw Error('Review settings again');
      }
      try {

        check();
        const old = snapshot();
        if (Object.keys(profile.display).some(key => profile.display[key] !== old.display[key])) {
          setDisplay(profile.display);
          undo.push(() => setDisplay(old.display));
        }
        if (profile.graphics !== old.graphics) {
          undo.push(() => graphics.setHub(old.graphics));
          platform.saveCodePreferences(() => graphics.setHub(profile.graphics));

        }
        check();
        // Apply all controls in the final, single guarded write.
        await manager.applySettingsCode(code, reviewedProfile);
      } catch {
        let failed = false;
        for (const restore of undo.reverse()) {
          try { platform.saveCodePreferences(restore); } catch { failed = true; }
        }
        if (!panel.hidden) page('entry', failed
          ? 'Could not finish saving. Check your display settings before trying again.'
          : 'Could not save this code. Check your settings and try again.');
        return;
      }
      if (onApplied?.()) return;
      if (!panel.hidden) page('home', 'Settings applied.');
      else update();
    }
    function cancel() {
      if (phase === 'saving') return;
      if (onCancel?.()) return;
      if (!panel.hidden) page('home', 'Cancelled. Your settings have not changed.', 'code-enter');
    }
    function prompt() {
      const state = trial, role = state.roles[0], name = input.displayName(state.profile.scan.switchBindings[role].code);
      const text = 'Press and release ' + name + (role === 'scan' ? ' to check Scan.' : ' to check Select and save.') +
        ' Use a different button or wait to cancel.';
      byId('code-try-message').textContent = text;
      const done = () => {
        if (state === trial && state.roles[0] === role) state.timer = setTimeout(cancel, 25000);
      };
      const ticket = readAloud(text);
      Promise.resolve(ticket?.finished).then(done, done);
    }
    function use() {
      if (!visible() || phase !== 'review') return;
      if (reviewed !== controlState()) {
        page('entry', 'Your controls changed. Review the code again.');
        return;
      }
      const profile = codec.decode(reviewedProfile);
      const roles = requiredChecks(profile);
      if (!roles.length) { void save(profile); return; }
      byId('code-try-title').textContent = 'Check your buttons';
      page('trial');
      lastUp = Date.now();
      trial = {roles, profile};
      prompt();
    }

    // Use the existing switch router before it translates physical keys.
    // Repeats, simulated presses and a held opening switch cannot confirm.
    const capture = window.NarbeSwitchCapture;
    const previousHandle = capture.handle, previousCancel = capture.cancel, previousNeutral = capture.neutral;
    capture.neutral = () => {
      previousNeutral();
      if (trial && input.isNeutral()) lastUp = Date.now();
    };
    capture.handle = event => {
      const code = event.code;
      if (event.isTrusted === false && (busy() || held.has(code))) return true;
      if (event.type === 'keyup' && held.delete(code)) {
        manager.finishCapture();
        lastUp = Date.now();
        if (trial && trial.down === code && !held.size && visible()) {
          trial.down = null;
          clearTimeout(trial.timer);
          trial.roles.shift();
          if (trial.roles.length) prompt();
          else void save(trial.profile);
        }
        return true;
      }
      // Text entry belongs to the explicit code-entry screen. Let mapped
      // switches scan its letter rows, even when bound to a letter or digit.
      if (visible() && phase === 'entry' && !event.isComposing && !event.altKey && !event.metaKey &&
          !event.ctrlKey && !input.resolve(code, manager.getSwitchPreferences()) &&
          /^(Key[A-Z]|(?:Digit|Numpad)[0-9])$/.test(code) && /^[a-zA-Z0-9]$/.test(event.key)) {
        if (event.type === 'keydown' && !event.repeat) type(event.key);
        return true;
      }
      if (!busy() || !visible()) return previousHandle(event);
      if (event.type !== 'keydown' || event.repeat || held.has(code)) return true;
      held.add(code);
      if (!trial) return true;
      if (held.size > 1 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing) {
        cancel();
        return true;
      }
      if (!input.isNeutral() || Date.now() - lastUp < manager.getInputSensitivity()) return true;
      const target = trial.profile.scan.switchBindings[trial.roles[0]];
      if (input.binding(code) !== target.code) cancel();
      else trial.down = code;
      return true;
    };
    capture.cancel = () => {
      previousCancel();
      held.clear();
      if (trial) cancel();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && trial) cancel();
    });

    // Six rows use the Settings scanner, including its normal brake, parking
    // and speech timing. A direct click or tap always chooses that key.
    const rows = [];
    let row = null;
    function selectRow(next) {
      row = next;
      back.textContent = '← ' + (row ? 'Rows' : entryBack());
      back.setAttribute('aria-label', row ? 'Back to keyboard rows' : 'Back to ' + entryBack());
    }
    function items() {
      if (panel.hidden || phase !== 'entry') return null;
      if (row) return [...row.children, back];
      const erase = byId('code-key-delete'), check = byId('code-key-review');
      return [...(complete(characters) ? [check] : rows), erase, entry, back].filter(el => !el.disabled);
    }
    function makeKey(parent, key, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'code-key-' + key;
      button.className = 'card-btn';
      button.textContent = key[0].toUpperCase() + key.slice(1);
      if (key.length === 1) label(button, sayKey(key));
      button.addEventListener('click', action);
      parent.append(button);
    }
    const keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    for (let i = 0; i < keys.length; i += 6) {
      const line = document.createElement('div');
      const chars = keys.slice(i, i + 6);
      line.id = 'code-row-' + i / 6;
      line.tabIndex = -1;
      line.className = 'code-row';
      line.setAttribute('role', 'group');
      label(line, 'Row. ' + [...chars].map(c => word[c] || c).join(', ') + '.');
      for (const ch of chars) makeKey(line, ch, () => type(ch));
      line.addEventListener('click', event => {
        if (event.target !== line || !visible() || phase !== 'entry' || complete(characters)) return;
        selectRow(line);
        refresh({fresh:true, capture:true, restoreId:line.firstElementChild.id});
        announce(line.firstElementChild.dataset.codeSpeech);
      });
      byId('code-pad').append(line);
      rows.push(line);
    }
    makeKey(byId('code-actions'), 'delete', () => type(deleteKey));
    makeKey(byId('code-actions'), 'review', preview);
    window.addEventListener('paste', event => {
      if (!visible() || phase !== 'entry') return;
      event.preventDefault();
      type((event.clipboardData?.getData('text/plain') || '').replace(/[\s-]/g, ''));
    });
    for (const button of [read, entry, review]) {
      button.addEventListener('click', () => readAloud(button.dataset.codeSpeech));
    }
    byId('code-enter').addEventListener('click', edit);
    byId('code-use').addEventListener('click', use);
    byId('code-stop').addEventListener('click', cancel);
    byId('code-cancel').addEventListener('click', cancel);
    manager.subscribe(update);
    graphics.subscribeHub(update);
    leave();
    function leave() {
      reviewing++;
      row = null;
      clearTimeout(trial?.timer);
      trial = null;
      phase = panel.dataset.phase = 'home';
      characters = '';
      byId('code-home').hidden = false;
      for (const id of ['code-entry','code-review','code-trial','code-status']) byId(id).hidden = true;
      back.hidden = false;
    }
    return {
      leave, busy, update, items, edit,
      highlight(item) {
        if (phase !== 'entry') return;
        for (const line of rows) {
          for (const key of line.children) {
            if (line === item) key.dataset.hubRow = 'active';
            else if (key.dataset.hubRow) delete key.dataset.hubRow;
          }
        }
      },
      reading: text => [tile, read, entry, review].some(button => button.dataset.codeSpeech === text) ||
        (visible() && (phase === 'entry' || text === status.textContent || /^Review your settings/.test(text))),
      back(key) {
        if (panel.hidden || phase === 'home') return false;
        if (phase === 'entry' && key === 'Backspace' && characters) type(deleteKey);
        else if (phase === 'entry' && row) {
          const restoreId = row.id;
          selectRow(null);
          refresh({fresh:true, capture:true, restoreId});
        }
        else if (phase === 'review') edit();
        else if (phase === 'entry') { if (!onCancel?.()) page('home', '', 'code-enter'); }
        else if (phase === 'trial') cancel();
        return true;
      }
    };
  }
  return {mount};
})();
