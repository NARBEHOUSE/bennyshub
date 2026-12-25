/* Switch steering uses the game's target lane and movement physics.
 * Physical switches, timing, repeats and sensitivity belong to the Hub. */
(function () {
  'use strict';
  const prefs = () => window.NarbeScanManager.getSettings();
  const label = code => window.NarbeSwitchInput?.label?.(code === 'Space' ? 'scan' : 'select') || code;
  const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const forced = () => prefs().selectionActivation === 'press' || prefs().longPressShortcuts === false;
  const activeMode = saved => !!window.NarbeSwitchInput?.desktop && (forced() || saved === 'lane');
  const modeName = mode => ({hold:'Hold to Slide', step:'Press to Step', lane:'Tap to steer'})[mode];
  const steeringLabel = saved => forced() && saved !== 'lane'
    ? 'Tap to steer. Saved steering is ' + modeName(saved) + '.' : modeName(saved);
  const describe = (players = 1) => (players === 2 || prefs().autoScan
    ? (players === 2 ? 'Each driver taps their own switch' : 'Tap ' + label('Enter')) +
      ' to move one lane in the lit direction. Tap again to keep going that way. Wait to switch sides.'
    : label('Space') + ' moves one lane left. ' + label('Enter') + ' moves one lane right.') +
    ' At either edge, tap outward three more times to pause.';

  function install(options) {
    let racing = false, paused = false, players = 1, serial = 0;
    let drivers = [];
    const held = new Map(), menuHeld = new Map();
    const active = () => racing && !paused && activeMode(options.saved());
    const split = () => active() && players === 2;
    const playerFor = code => players === 2 && code === 'Enter' ? 1 : 0;
    const menuOwner = () => options.menuOwner?.() || null;
    const menuActive = () => !!options.menu()?.active;
    const identity = (code = 'Enter') => {
      if (menuActive()) {
        const scan = options.menu();
        return 'card:' + scan.context.key + ':' + (scan.getState()?.id ?? 'blank');
      }
      const i = playerFor(code);
      return serial + ':' + i + ':' + (drivers[i]?.direction || 'road');
    };

    function menuDown(code) {
      const scan = options.menu();
      if (!scan?.active || (menuOwner() && menuOwner() !== code) || menuHeld.has(code)) return;
      options.unlock();
      const step = options.step(code);
      // Brake is an immediate toggle even when the other choices use release.
      const brake = step && scan.brakePress();
      if (brake) scan.brakeRelease();
      menuHeld.set(code, {target:identity(code), step, brake});
      scan.setInputHeld(true);
    }
    function menuUp(code) {
      const token = menuHeld.get(code);
      if (!token) return;
      menuHeld.delete(code);
      const scan = options.menu();
      if (!scan?.active) return;
      if (!token.brake && token.target === identity(code)) {
        if (token.step) scan.step(1);
        else scan.select();
      }
      scan.setInputHeld(menuHeld.size > 0);
    }
    function cancelMenu() {
      menuHeld.clear();
      options.menu()?.setInputHeld(false);
    }

    function clearEdge(p) { p.edge = null; p.taps = 0; }
    function speak(p, text) {
      window.NarbeVoiceManager?.speak((players === 2 ? 'Player ' + (p.i + 1) + '. ' : '') + text);
    }
    function draw(p) {
      options.indicate?.(p.i, p.direction, p.taps);
    }
    function arm(p) {
      clearTimeout(p.timer);
      if (!p.auto || p.braked || p.held || p.finished) return;
      // Every tap buys a new full interval in the same direction. The lane
      // itself never changes when the light moves or the player lets go.
      p.timer = setTimeout(() => {
        if (!active() || drivers[p.i] !== p || p.held || p.braked) return;
        p.direction *= -1;
        clearEdge(p);
        draw(p);
        speak(p, p.direction < 0 ? 'Left' : 'Right');
        arm(p);
      }, prefs().scanInterval);
    }
    function mount() {
      options.stopSteer();
      const snapshot = options.drivers();
      drivers = snapshot.map((d, i) => {
        const auto = players === 2 || prefs().autoScan;
        const p = {i, auto, direction:auto ? (d.target === d.min ? 1 : -1) : 0,
          target:d.target, finished:d.finished, taps:0, edge:null};
        if (!d.finished) { draw(p); arm(p); }
        return p;
      });
    }
    function unmount() {
      for (const p of drivers) clearTimeout(p.timer);
      drivers = [];
    }
    // The game calls this from the simulation loop. No switch or hazard
    // interrupts the race. A hidden window is suspended by lostFocus().
    function blocked() {
      if (!active()) return false;
      if (document.hidden) return true;
      if (!drivers.length && options.ready()) mount();
      if (drivers.length) {
        const state = options.drivers();
        for (const p of drivers) {
          const d = state[p.i];
          if (!d || d.finished) {
            if (!p.finished) { clearTimeout(p.timer); p.finished = true; }
          } else if (d.target !== p.target || (p.taps && (d.lane !== p.edge ||
              p.edge !== (p.edgeDir < 0 ? d.min : d.max)))) {
            clearEdge(p);
            p.target = d.target;
            draw(p);
          }
        }
      }
      return false;
    }
    function freeze({detail}) {
      const {code, frozen} = detail;
      if (!frozen) {
        const p = held.get(code);
        held.delete(code);
        if (p && drivers[p.i] === p) {
          p.held = false;
          if (!p.auto) { p.direction = 0; draw(p); }
          arm(p);
        }
        return;
      }
      if (!active() || held.has(code) || !options.ready()) return;
      if (!drivers.length) mount();
      const p = drivers[playerFor(code)];
      if (!p || p.finished) return;
      held.set(code, p);
      p.held = true;
      clearTimeout(p.timer);
    }
    function action({detail}) {
      const code = detail.code;
      const p = held.get(code);
      if (!active() || !p || p.finished || drivers[p.i] !== p) return;
      options.unlock();
      if (players === 1 && p.auto && code === 'Space') {
        if (prefs().spaceBrake) p.braked = !p.braked;
        else { p.direction *= -1; clearEdge(p); }
        draw(p);
        speak(p, p.braked ? 'Scan paused' : p.direction < 0 ? 'Left' : 'Right');
        return;
      }
      const d = options.drivers()[p.i];
      if (!d || d.finished) return;
      if (!p.auto) p.direction = code === 'Space' ? -1 : 1;
      const limit = p.direction < 0 ? d.min : d.max;
      if (d.target !== limit) {
        // Count from the last committed target, even mid-crossing.
        clearEdge(p);
        p.target = d.target + p.direction;
        options.commit(p.i, p.target);
      } else if (d.lane === limit) {
        // Reaching the edge does not count. Only additional outward taps do.
        if (p.edge !== limit || p.edgeDir !== p.direction) {
          clearEdge(p);
          p.edge = limit;
          p.edgeDir = p.direction;
        }
        if (++p.taps === 3) { options.pause(players === 2 ? p.i : -1); return; }
        speak(p, p.taps === 1 ? 'Edge. Two more taps to pause.' : 'One more tap to pause.');
      }
      draw(p);
    }
    function cancel() {
      cancelMenu();
      held.clear();
      for (const p of drivers) {
        p.held = false;
        clearEdge(p);
        if (!p.auto) p.direction = 0;
        draw(p);
        arm(p);
      }
    }
    function suspend() {
      if (!racing || paused) return;
      paused = true;
      ++serial;
      unmount();
      cancel();
    }
    function stop() {
      suspend();
      racing = paused = false;
    }
    function start(count) {
      stop();
      players = count;
      racing = true;
      ++serial;
    }
    function resume() {
      if (!racing || !paused) return;
      paused = false;
      ++serial;
    }
    window.addEventListener('narbe-tap-action', action);
    window.addEventListener('narbe-tap-freeze', freeze);
    document.addEventListener('narbe-input-cancelled', cancel);
    function lostFocus() {
      cancel();
      if (active()) options.pause(-1);
    }
    window.addEventListener('blur', lostFocus);
    window.addEventListener('pagehide', lostFocus);
    document.addEventListener('visibilitychange', () => { if (document.hidden) lostFocus(); });
    // A changed binding or activation policy cannot inherit an action or
    // resume a moving vehicle behind an obsolete decision card.
    function inputPolicy() {
      const {selectionActivation, longPressShortcuts, repeatWhileHeld, switchBindings, autoScan} = prefs();
      return JSON.stringify([selectionActivation, longPressShortcuts, repeatWhileHeld, switchBindings, autoScan]);
    }
    let policy = inputPolicy();
    window.NarbeScanManager.subscribe(() => {
      const changed = inputPolicy();
      if (policy === changed) return;
      policy = changed;
      cancel();
      if (racing && !paused) {
        options.stopSteer();
        options.pause(-1);
      }
    });
    const enabled = () => activeMode(options.saved());
    const api = {active, split, enabled, menuActive, menuOwner, menuDown, menuUp, cancelMenu, identity,
      menuSelects:code=>menuActive() && !options.step(code),
      blocked, start, resume, suspend, stop, indicator:i=>drivers[i]};
    window.NarbeDrivingTap = api;
    return api;
  }
  window.NarbeLanePilot = {install, label, describe, activeMode, modeName, steeringLabel, forced, escape};
})();
