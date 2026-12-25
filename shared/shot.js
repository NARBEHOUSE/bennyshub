// Live switch actions. The game keeps its clock, physics, native holds and pointer input.
// Switch edges have already passed the Hub binding and sensitivity guard.
(function (win) {
  'use strict';
  const settings = () => win.NarbeScanManager?.getSettings?.() || {};
  function incremental() {
    const p = settings();
    return !!p.incrementalAimCharge && (p.selectionActivation === 'press' || p.longPressShortcuts === false);
  }

  // Work in the game's units so aim assist and game speed can still vary the rate.
  // The first frame visibly at the top starts a full second of dwell.
  function cycle() {
    let direction, hold;
    function reset() { direction = 1; hold = 0; }
    reset();
    function advance(value, max, amount, seconds) {
      if (hold > 0) {
        if (seconds <= hold + 1e-9) {
          hold = Math.max(0, hold - seconds);
          return max;
        }
        amount *= (seconds - hold) / seconds;
        hold = 0;
      }
      const next = value + direction * amount;
      if (next >= max && direction > 0) {
        direction = -1;
        hold = 1;
        return max;
      }
      if (next <= 0) { reset(); return 0; }
      return next;
    }
    return {reset, advance, get rising() { return direction === 1; }};
  }

  const controls = new Set();
  function handle(code) {
    for (const control of controls) if (control.active()) return control.handle(code);
    return false;
  }

  // Only a live aim or power control can offer a hold shortcut. Never
  // start a hold on a menu, then transfer it to a newly opened shot.
  function pressShortcut() {
    for (const c of controls) {
      if (c.active() && c.canPause()) return {delay:5000,run:c.pause};
    }
    return null;
  }

  // Use the game's own caption, meter or button. No shared overlay.
  function cue(item, status, value) {
    if (status?.parked) return 'Parked';
    if (!item) return '';
    return [item.label, value, status?.braked ? 'Scan paused' : ''].filter(Boolean).join(' · ');
  }
  function create({active, label, pause, speak, directions, adjust, highlight}) {
    let phase, scanner, frame, choices, index = 0;
    const say = text => speak ? speak(text) : win.NarbeVoiceManager?.speak(text);
    function draw(item, status = {}, value = '') { highlight?.(item, status, value); }
    function reset() {
      phase = choices = null;
      index = 0;
      scanner?.dispose();
      scanner = null;
      highlight?.(null);
    }
    function sync() {
      if (!active()) {
        if (phase) reset();
        return;
      }
      const action = label();
      const steps = incremental() && directions?.();
      const auto = steps && settings().autoScan;
      const key = [action, steps, auto].join('|');
      if (phase === key) return;
      reset();
      phase = key;
      choices = action ? [{id:'action',label:action}] : [];
      if (steps) {
        choices.push({id:'more',label:steps[1],delta:1}, {id:'less',label:steps[0],delta:-1});
      }
      if (pause) choices.push({id:'pause',label:'Pause'});
      if (auto) {
        // Reuse the Hub's one-switch timer, speech, parking and brake. Ordinary
        // live shots keep their own timing and never acquire a menu timer.
        scanner = win.NarbeScanManager.createChoiceScan({
          choice:true, holdThreshold:2000, items:choices, speak:say,
          badge:{update(){},destroy(){}},
          // The silent gap between passes is not a selectable shot.
          // Reserve null for resets, where games restore the primary label.
          onHighlight(item,state) {
            const blank = !item && !state.parked && state.index === -1;
            draw(blank ? {id:'blank',label:'…'} : item,state);
          }
        });
        if (!scanner.getState().parked) scanner.step(1);
      } else if (steps || !action) draw(choices[0]);
    }
    function select(code) {
      sync();
      if (!choices?.length) return false;
      if (code === 'Space') {
        if (scanner) {
          if (scanner.brakePress()) scanner.brakeRelease();
          else scanner.step(1);
        } else {
          index = (index + 1) % choices.length;
          draw(choices[index]);
          say(choices[index].label);
        }
        return true;
      }
      if (code !== 'Enter') return false;
      const state = scanner?.getState();
      if (state && state.index < 0) { scanner.select(); return true; }
      const item = choices[state?.index ?? index];
      if (item.delta) {
        const value = adjust(item.delta);
        draw(item, state, value);
        say([item.label, value].filter(Boolean).join('. '));
        return true;
      }
      reset();
      if (item.id === 'pause') { pause(); return true; }
      return false; // Primary action stays in the game's existing listener.
    }
    function frozen() {
      return !!(choices?.[index]?.id === 'pause' && index > 0) ||
        !!(incremental() && active() && directions?.());
    }
    function watch() {
      sync();
      frame = win.requestAnimationFrame(watch);
    }
    function dispose() {
      controls.delete(control);
      win.cancelAnimationFrame?.(frame);
      win.removeEventListener?.('blur', reset);
      win.removeEventListener?.('pointerdown', reset, true);
      reset();
    }
    const canPause = () => !!pause && !!label() && active();
    const control = {active, handle:select, frozen, reset, dispose, canPause,
      pause() { if (controls.has(control) && canPause()) { reset(); pause(); } }
    };
    controls.add(control);
    win.addEventListener('blur', reset);
    win.addEventListener('pointerdown', reset, true);
    if (win.requestAnimationFrame) frame = win.requestAnimationFrame(watch);
    return control;
  }
  win.NarbeShot = {cycle, create, incremental, handle, cue, pressShortcut};
})(window);
