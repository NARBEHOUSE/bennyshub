/* The Hub scanner owns every dialog except physical key capture. */
window.NarbeSwitchSettings = (function () {
  'use strict';

  function label(button) {
    return window.NarbeSwitchInput.displayName(button.code);
  }
  const key = code => ({type:'key', code});
  const defaults = {selectionActivation:'release', longPressShortcuts:true, repeatWhileHeld:'game', pressHoldShortcuts:false};
  const defaultPair = {version:1, scan:key('Space'), select:key('Enter')};
  const pairLabel = pair => 'Scan with ' + label(pair.scan) + '. Select with ' + label(pair.select) + '.';
  const noChange = 'No change. Your old button still works.';

  // The router delivers an accepted down followed by one commitment at the
  // configured edge. Keep the next choice still until the device is neutral.
  function createTap({owner, context, input, manager, onNeutral, warningActive}) {
    const pending = new Map();
    let frozen = null, timer;
    function identity() {
      const state = owner()?.getState();
      return state && JSON.stringify([context(), state.id, state.parked]);
    }
    function freeze() {
      if (!frozen) return;
      const scanner = owner();
      if (!scanner) return;
      if (frozen !== scanner) frozen.setInputHeld(false);
      frozen = scanner;
      scanner.setInputHeld(true);
    }
    function cancel() {
      clearTimeout(timer);
      pending.clear();
      if (!warningActive?.()) frozen?.setInputHeld(false);
      frozen = null;
    }
    function neutral() {
      if (!input.isNeutral()) return;
      onNeutral?.();
      if (pending.size || !frozen) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!pending.size && input.isNeutral()) cancel();
      }, manager.getInputSensitivity());
    }
    function down(code) {
      const scanner = owner();
      if (!scanner || pending.has(code)) return;
      clearTimeout(timer);
      const action = { scanner, target:identity(), brake:false };
      pending.set(code, action);
      frozen = scanner;
      freeze();
      if (code === 'Space' && scanner.brakePress()) {
        // In tap mode a brake press toggles once even if held for a long time.
        action.brake = true;
        scanner.brakeRelease();
      }
    }
    function up(code) {
      const action = pending.get(code);
      if (!action) return;
      pending.delete(code);
      if (!action.brake && action.scanner === owner() && action.target === identity()) {
        if (code === 'Space') action.scanner.step(1);
        else if (code === 'Enter') action.scanner.select();
      }
      freeze();
      neutral();
    }
    return {active:()=>!!owner(), identity, down, up, cancel, neutral, freeze};
  }

  function mount(host, {manager, input, refreshScan, announce, active, home, onLabels}) {
    const document = host.ownerDocument;
    const preferences = () => manager.getSwitchPreferences();
    const cards = new Map();
    let page = '', origin = '', saving = false;
    let change = null, proposed = null, generation = 0, timer, speechLimit, promptTicket;
    let onConfirm;
    const held = new Set();
    const roles = {scan:'Scan', select:'Select'};

    function node(tag, className, text) {
      const item = document.createElement(tag);
      if (className) item.className = className;
      if (text !== undefined) item.textContent = text;
      return item;
    }
    function card(id, title, onClick) {
      const button = node('button', 'card-btn switch-card');
      button.type = 'button';
      button.id = id;
      const value = node('span', 'pill');
      value.id = id.replace(/-toggle$/, '') + '-status';
      const detail = node('p', 'desc');
      button.append(node('div', 'btn-title', title), value, detail);
      button.onclick = event => {
        if (active() && !saving && !page && !button.hidden) onClick(id, event.detail > 0);
      };
      grid.append(button);
      cards.set(id, {button, title, value, detail});
    }
    function show(id, value, detail, pressed) {
      const entry = cards.get(id);
      entry.value.textContent = value;
      entry.detail.textContent = detail;
      entry.button.setAttribute('aria-label', [entry.title, value, detail].join('. '));
      if (pressed !== undefined) entry.button.setAttribute('aria-pressed', String(pressed));
    }

    const grid = node('div', 'grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Switch controls');
    const notice = node('p', 'switch-notice');
    notice.id = 'switch-notice';
    notice.setAttribute('role', 'status');
    notice.hidden = true;
    const modal = node('div', 'modal-overlay');
    modal.id = 'switch-dialog';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'switch-heading');
    modal.setAttribute('aria-describedby', 'switch-prompt');
    const panel = node('div', 'modal-content');
    const heading = node('h2');
    heading.id = 'switch-heading';
    heading.tabIndex = -1;
    const prompt = node('p');
    prompt.id = 'switch-prompt';
    prompt.setAttribute('aria-live', 'polite');
    const parked = node('p', 'switch-parked');
    parked.hidden = true;
    const actions = node('div', 'modal-buttons');
    function action(id, title, callback) {
      const button = node('button', 'card-btn', title);
      button.id = id;
      button.type = 'button';
      button.onclick = () => { if (page && active() && !saving) callback(); };
      actions.append(button);
      return button;
    }
    action('switch-cancel', 'Cancel', cancel);
    const confirm = action('switch-confirm', '', () => onConfirm?.());
    panel.append(heading, prompt, parked, actions);
    modal.append(panel);
    const testing = node('p', 'desc', 'These settings apply across the Hub, games and tools.');
    const section = node('h2', '', 'Universal switch settings');
    section.id = 'switch-settings-heading';
    grid.setAttribute('aria-labelledby', section.id);
    if (host.prepend) host.prepend(section, testing, grid, notice, modal);
    else host.append(section, testing, grid, notice, modal);

    card('selection-activation-toggle', 'Button timing', id => {
      const value = preferences().selectionActivation === 'press' ? 'release' : 'press';
      save({selectionActivation:value}, id);
    });
    // Both previous repeat values have the same effect when shortcuts are off.
    // Keep the stored fields compatible and expose only the three distinct behaviors.
    card('hold-behavior-toggle', 'Holding a button', id => {
      if (preferences().selectionActivation === 'press') {
        save({pressHoldShortcuts:!preferences().pressHoldShortcuts}, id);
        return;
      }
      const {longPressShortcuts, repeatWhileHeld} = preferences();
      if (!longPressShortcuts) save({longPressShortcuts:true, repeatWhileHeld:'game'}, id);
      else if (repeatWhileHeld === 'game') save({repeatWhileHeld:'once'}, id);
      else save({longPressShortcuts:false}, id);
    });
    card('incremental-aim-charge-toggle', 'Aiming and charging', id => {
      save({incrementalAimCharge:!preferences().incrementalAimCharge}, id);
    });
    // Move the existing sensitivity control, including its scanner listener
    // and live value. Both activation modes use the same stored setting.
    const sensitivity = document.getElementById?.('sensitivity-toggle');
    if (sensitivity) {
      sensitivity.classList.add('switch-card');
      sensitivity.replaceChildren(sensitivity.querySelector('.btn-title'),
        sensitivity.querySelector('.pill'), sensitivity.querySelector('.desc'));
      grid.append(sensitivity);
    }
    card('change-scan-button', 'Change Scan Button', (id, pointer) => capture('scan', id, null, pointer));
    card('change-select-button', 'Change Select Button', (id, pointer) => capture('select', id, null, pointer));
    function confirmReset(id, message, patch) {
      input.confirmSetting({button:cards.get(id).button, message, confirm:()=>save(patch, id)});
    }
    card('reset-buttons', 'Reset Buttons', id => confirmReset(id,
      'Tap again to scan with Spacebar and select with Return (Enter).', {switchBindings:defaultPair}));
    card('reset-activation', 'Reset button timing', id => confirmReset(id,
      'Tap again to restore “When you let go” and “Hold and repeat”.', defaults));

    function render() {
      const prefs = preferences(), pair = prefs.switchBindings;
      const press = prefs.selectionActivation === 'press', shortcuts = prefs.longPressShortcuts;
      const once = prefs.repeatWhileHeld === 'once';
      const {autoScan, spaceBrake} = manager.getSettings();
      const buttons = autoScan ? 'Select' : 'Scan or Select';
      cards.get('incremental-aim-charge-toggle').button.hidden = !press && shortcuts;
      show('selection-activation-toggle', press ? 'When you press down' : 'When you let go',
        press ? 'Press ' + buttons + ' to act right away.'
          : 'Tap ' + buttons + '. The action happens when you let go.');
      const example = autoScan && spaceBrake
        ? (once ? 'You can still hold to steer or charge. In Build n Bash, holding Select on Build adds just one block.'
          : 'Hold to steer or charge. In Build n Bash, holding Select on Build can add blocks until you let go.')
        : (once ? 'You can still hold to steer or charge. Hold Scan for 3 seconds to move back just one menu item.'
          : 'Hold to steer or charge. Hold Scan for 3 seconds to keep moving backward through the menu.');
      if (press) {
        const hint = autoScan && spaceBrake ? '' : 'Hold Scan to go back through a menu. ';
        show('hold-behavior-toggle', prefs.pressHoldShortcuts ? 'Hold for shortcuts' : 'Shortcuts off',
          prefs.pressHoldShortcuts
            ? hint + 'Hold Select for 2 seconds on a keyboard row for word suggestions, or 5 seconds while aiming to pause in supported games.'
            : 'Each press acts once, even if you keep holding the button.');
      } else show('hold-behavior-toggle', !shortcuts ? 'Taps only' : once ? 'Hold without repeating' : 'Hold and repeat',
        shortcuts ? example : 'Even a long press counts as one tap when you let go. Use taps to steer or charge.');
      show('incremental-aim-charge-toggle', prefs.incrementalAimCharge ? 'Step by step' : 'Automatic',
        prefs.incrementalAimCharge ? 'Select a direction or power change to move one step at a time.'
          : 'Aim moves on its own. Power rises and falls until you select.');
      show('change-scan-button', label(pair.scan), 'Replace the button that moves to the next item.');
      show('change-select-button', label(pair.select), 'Replace the button that selects a highlighted item.');
      show('reset-buttons', 'Two taps', 'Restore Spacebar and Return (Enter). Keep the other settings.');
      show('reset-activation', 'Two taps', 'Restore “When you let go” and “Hold and repeat”. Keep your buttons.');
      onLabels?.(prefs);
    }

    function stopPrompt() {
      generation++;
      clearTimeout(timer);
      clearTimeout(speechLimit);
      promptTicket?.cancel?.();
      promptTicket = null;
    }
    function speak(text, after) {
      stopPrompt();
      const current = generation;
      try { promptTicket = announce(text); } catch (_) { /* Inactivity recovery still runs. */ }
      if (!after) return;
      let done = false;
      function finish() {
        if (current !== generation || done) return;
        done = true;
        clearTimeout(speechLimit);
        timer = setTimeout(after, 20000);
      }
      speechLimit = setTimeout(finish, 10000);
      Promise.resolve(promptTicket?.finished).then(finish, finish);
    }
    function listen(text) {
      prompt.textContent = text;
      speak(text, cancel);
    }
    function dialog(name, title, text, yes, commit) {
      stopPrompt();
      page = name;
      onConfirm = commit;
      heading.textContent = title;
      prompt.textContent = text;
      confirm.hidden = !yes;
      confirm.textContent = yes || '';
      parked.hidden = true;
      modal.hidden = false;
      heading.focus({preventScroll:true});
      panel.scrollTop = 0;
      refreshScan({fresh:true, capture:!!change});
      if (!change) speak([title, text, parked.hidden ? '' : parked.textContent].join('. '));
    }
    function close(text, restoreId = origin) {
      stopPrompt();
      change = proposed = onConfirm = null;
      page = '';
      modal.hidden = true;
      // Ordinary changes already show their new value on the card. Reserve
      // the status line for results the card itself cannot explain.
      const extra = text && text !== cards.get(restoreId)?.button.getAttribute('aria-label');
      notice.dataset.owner = restoreId || '';
      notice.hidden = !extra;
      notice.textContent = extra ? text : '';
      refreshScan({restoreId});
      if (text && active()) announce(text);
    }
    function cancel() {
      if (!page || saving) return;
      if (page === 'auto') { finishOneSwitch(false); return; }
      close(change || proposed ? noChange : 'No change.');
    }

    async function save(patch, id) {
      if (saving || !active()) return;
      saving = true;
      stopPrompt();
      const previous = preferences().switchBindings;
      let message;
      try {
        await manager.saveSwitchPreferences(patch);
        render();
        if (patch.switchBindings) message = 'Buttons saved. ' + pairLabel(preferences().switchBindings);
        else if (id === 'reset-activation') message = 'Button timing reset. Your buttons are unchanged.';
        else message = cards.get(id).button.getAttribute('aria-label');
      } catch (_) {
        render();
        message = 'Could not save. Your settings are unchanged.' + (patch.switchBindings ? ' ' + pairLabel(previous) : '');
      } finally {
        saving = false;
      }
      close(message, id);
    }

    function capture(role, id, trialPair, pointer = false) {
      origin = id;
      change = {role, trialPair, pointer, waiting:true, lastUp:-Infinity, candidate:null, confirmOnUp:null};
      dialog('listen', trialPair ? 'Try your new Select button' : 'Change ' + roles[role] + ' Button',
        'Release your buttons to begin.');
      neutral();
      if (change?.waiting) speak(prompt.textContent, cancel);
    }
    function neutral() {
      if (!change?.waiting || held.size || !input.isNeutral()) return;
      change.waiting = false;
      if (!change.pointer) change.lastUp = Date.now();
      listen(change.trialPair ? 'Press ' + label(change.trialPair.select) + ' to try Select and save both buttons.'
        : 'Press the button you want to use for ' + (change.role === 'scan' ? 'scanning.' : 'selecting.'));
    }
    function commitCandidate() {
      const {candidate, role, trialPair} = change;
      if (trialPair) { save({switchBindings:trialPair}, origin); return; }
      const old = preferences().switchBindings;
      if (candidate === old[role].code) { close(noChange); return; }
      const other = role === 'scan' ? 'select' : 'scan';
      const conflict = candidate === old[other].code;
      const next = {...old, [role]:key(candidate)};
      if (!conflict) { save({switchBindings:next}, origin); return; }
      next[other] = old[role];
      change = null;
      proposed = next;
      dialog('swap', 'Swap buttons?', pairLabel(next) + ' Use your old buttons to choose Cancel or Swap.',
        'Swap', () => {
          // A new Select must work even for a player who can only press Select.
          if (role === 'scan') capture('select', origin, next);
          else save({switchBindings:next}, origin);
        });
    }
    function handle(event) {
      const {code, type} = event;
      const down = type === 'keydown';
      // Consume both ends even if Cancel closed the prompt between the edges.
      if (event.isTrusted === false) return !!change || held.has(code);
      if (!down && held.delete(code)) {
        manager.finishCapture?.();
        if (change && !saving) {
          change.lastUp = Date.now();
          if (change.waiting) neutral();
          else if (change.confirmOnUp === code && !held.size) {
            change.confirmOnUp = null;
            commitCandidate();
          }
        }
        return true;
      }
      if (!change || !active()) return false;
      if (!down) return false; // let the routing layer finish the opening press
      if (event.repeat || held.has(code)) return true;
      held.add(code);
      if (saving) return true;
      if (['Escape','BrowserBack','Backspace'].includes(code)) { cancel(); return true; }
      if (change.waiting) return true;
      const valid = input.binding(code);
      if (held.size > 1 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          event.isComposing || !valid) {
        change.confirmOnUp = change.candidate = null;
        listen('That button can’t be used. Try another one.');
        return true;
      }
      if (Date.now() - change.lastUp < manager.getInputSensitivity()) return true;
      if (change.trialPair) {
        if (valid === change.trialPair.select.code) change.confirmOnUp = code;
        else listen('Use ' + label(change.trialPair.select) + ' to select. Cancel keeps your old buttons.');
      } else if (change.candidate === valid) {
        change.confirmOnUp = code;
        listen(label(key(valid)) + '. Release to keep this button.');
      } else {
        change.candidate = valid;
        listen(label(key(valid)) + '. Press it again to keep it.');
      }
      return true;
    }

    function finishOneSwitch(keep) {
      manager.previewAutoScan(null);
      if (keep) manager.updateSettings({autoScan:true});
      close('', null);
      home();
    }
    function startOneSwitch() {
      manager.previewAutoScan(true);
      const select = label(preferences().switchBindings.select);
      const start = manager.getSettings().parking !== 'off' ? 'Press ' + select + ' to start scanning. ' : '';
      dialog('auto', 'Start with one switch', start + 'Wait for Keep Auto Scan. Press ' + select + ' to choose it.',
        'Keep Auto Scan', () => finishOneSwitch(true));
    }
    function highlight(state) {
      if (state.id !== notice.dataset.owner) notice.hidden = true;
      parked.hidden = !page || !state.parked;
      parked.textContent = parked.hidden ? '' : 'Parked. Press ' + label(preferences().switchBindings.select) + ' to start scanning.';
    }
    function items() {
      if (!page) return null;
      if (change) return [];
      return Array.from(modal.querySelectorAll('button:not([disabled])')).filter(el => !el.closest('[hidden]'));
    }
    function releaseFocus() {
      input.cancelSetting();
      if (saving) return;
      held.clear();
      if (change || proposed || page === 'auto') cancel();
    }
    window.NarbeSwitchCapture = {handle, cancel:releaseFocus, neutral};
    manager.subscribe(render);
    render();
    return {startOneSwitch, highlight, items, cancel, releaseFocus,
      context:()=>page, busy:()=>saving || !!change};
  }
  return {mount, label, createTap};
})();
