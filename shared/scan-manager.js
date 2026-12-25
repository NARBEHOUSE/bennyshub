/**
 * Shared scan settings and the existing release cooldown / anti-rapid-press guard.
 * Platform storage, frame transport and key capture live in platform.js.
 */
window.NarbeScanManager = (function () {
  'use strict';
  const SCAN_SPEEDS = [1000, 2000, 3000, 4000, 5000];
  const INPUT_SENSITIVITIES = [50, 100, 200, 300];
  const DEFAULT_SETTINGS = {
    autoScan: false, rowScanning: false, scanSpeedIndex: 1, inputSensitivityIndex: 0,
    parking: 'off', loopsBeforeParking: 2, spaceBrake: true, waitForSpeech: false
  };
  const valid = {
    autoScan: value => typeof value === 'boolean',
    rowScanning: value => typeof value === 'boolean',
    scanSpeedIndex: value => Number.isInteger(value) && value >= 0 && value < SCAN_SPEEDS.length,
    inputSensitivityIndex: value => Number.isInteger(value) && value >= 0 && value < INPUT_SENSITIVITIES.length,
    parking: value => ['off', 'chosen', 'auto'].includes(value),
    loopsBeforeParking: value => [1, 2, 3].includes(value),
    spaceBrake: value => typeof value === 'boolean',
    waitForSpeech: value => typeof value === 'boolean'
  };
  // Preserve legacy six-second saves at the new five-second maximum.
  function normalize(raw) {
    const next = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(valid)) {
      const value = key === 'scanSpeedIndex' && raw?.[key] === 5 ? 4 : raw?.[key];
      if (valid[key](value)) next[key] = value;
    }
    const optional = window.NarbeSwitchInput?.normalizePatch(raw);
    // Keep bindings stable across ordinary redraws and unrelated scan saves.
    if (optional?.switchBindings && settings?.switchBindings &&
        JSON.stringify(optional.switchBindings) === JSON.stringify(settings.switchBindings)) {
      optional.switchBindings = settings.switchBindings;
    }
    return Object.assign(next,optional);
  }
  let settings, previewAuto = null;
  let observers = [];
  function getPublicState(value = settings) {
    const effective = window.NarbeSwitchInput?.desktop ? window.NarbeSwitchInput.preferences(value) : null;
    return {
      ...value,
      ...effective,
      ...(effective?.selectionActivation === 'press' ? {repeatWhileHeld:'once'} : {}),
      ...(previewAuto === null ? {} : {autoScan:previewAuto}),
      scanInterval: SCAN_SPEEDS[value.scanSpeedIndex],
      inputSensitivity: INPUT_SENSITIVITIES[value.inputSensitivityIndex]
    };
  }
  const store = window.NarbePlatform.settings.open({
    key: 'narbe-scan-settings', normalize, project: getPublicState,
    onChange(value) {
      settings = value;
      for (const callback of [...observers]) {
        try { callback(getPublicState()); } catch (error) { console.error('NarbeScanManager: observer', error); }
      }
    }
  });
  settings = store.readCached();
  // Browser preferences are already available; native preferences arrive over IPC.
  // Never let an early switch press use the cached sensitivity in their place.
  let inputReady = store.synchronous !== false;
  const ready = Promise.resolve(store.ready).then(() => { inputReady = true; return getPublicState(); });
  function getInputSensitivity() { return INPUT_SENSITIVITIES[settings.inputSensitivityIndex]; }
  function updateSettings(patch, inline) {
    if (!patch || typeof patch !== 'object') return;
    // The Hub card supplies its own button. A game or tool can request the
    // same change through any of the existing manager setters.
    if (patch.autoScan === false && settings.autoScan && typeof window.settingsOwnsScan !== 'function' &&
        window.NarbeSwitchInput?.confirmAutoOff?.(() => {
          saveSettings({autoScan:false});
          inline?.refresh?.();
        }, {inline})) {
      const {autoScan, ...other} = patch;
      if (Object.keys(other).length) saveSettings(other);
      return true;
    }
    saveSettings(patch);
  }
  function saveSettings(patch) {
    const next = { ...settings };
    for (const key of Object.keys(valid)) {
      const value = key === 'scanSpeedIndex' && patch[key] === 5 ? 4 : patch[key];
      if (valid[key](value)) next[key] = value;
    }
    settings = store.save(next);
  }

  // A valid press has NO minimum length. The original guard consumes BOTH ends
  // of a bounce, but always lets a valid short press release reach the app.
  const sharedClock = window.NarbeSwitchInput?.cooldown;
  const clock = sharedClock || {last:-Infinity,byCode:Object.create(null)};
  const lastKeyUpTimes = clock.byCode;
  const blockedInteractions = new Set(); // IDs currently in a blocked sequence
  const loadingInteractions = new Set(); // Presses begun before native preferences were ready
  const acceptedHeld = new Set();    // Keys whose current press was let through and is still down

  /**
   * Reset normal input tracking state. Startup-held keys still need their release.
   * CRITICAL: call this when transitioning from an iframe back to the hub, or a
   * key that was down when the iframe closed stays flagged and the hub stops
   * responding to the player's switch with nobody able to clear it.
   */
  function resetInputState() {
    if (!sharedClock) {
      clock.last = -Infinity;
      for (const key in lastKeyUpTimes) delete lastKeyUpTimes[key];
    }
    blockedInteractions.clear();
    acceptedHeld.clear();
  }

  function handleGlobalInput(e) {
    let id;
    let isTargetEvent = false;

    // 1. Identify Source
    if (e.type.startsWith('key')) {
      // Only target Space and Enter - the two keys a switch interface sends
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        id = sharedClock && e.code === 'NumpadEnter' ? 'Enter' : e.code;
        isTargetEvent = true;
      }
    } else {
      // Mouse and touch provide direct navigation, not switch input,
      // so they are not filtered. Bounce only happens on physical switches.
      return;
    }

    // Pass through non-target keys (e.g. arrows, letters)
    if (!isTargetEvent) return;

    // Consume both ends of input begun while native preferences load. A key held
    // across readiness stays rejected through its release, even if a new menu
    // resets normal cooldown tracking. There is no queued/replayed activation.
    if (!inputReady || loadingInteractions.has(id)) {
      if (e.type === 'keydown') loadingInteractions.add(id);
      else {
        loadingInteractions.delete(id);
        lastKeyUpTimes[id] = Date.now();
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      return false;
    }

    // 2. Start of Sequence (Down)
    if (e.type === 'keydown' || e.type === 'mousedown' || e.type === 'touchstart') {

      const now = Date.now();
      const sensitivity = getInputSensitivity();

      // Auto-repeat of a press that was already let through is not a new press.
      // The cooldown below must not catch it: releasing the OTHER switch while
      // this one is held starts a cooldown, and blocking a repeat here would
      // also swallow this key's release, so a held Enter would charge forever.
      if (e.repeat && acceptedHeld.has(id)) return;

      // Strict global cooldown from the last VALID release
      if (now - clock.last < sensitivity) {
        blockedInteractions.add(id);
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        return false;
      }

      // ANTI-RAPID-PRESS: block if this key was released too recently (any
      // release, valid or not). Stops rapid tapping being read as a long hold.
      const lastUpForThisKey = lastKeyUpTimes[id] ?? -Infinity;
      if (!e.repeat && now - lastUpForThisKey < sensitivity) {
        blockedInteractions.add(id);
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        return false;
      }

      // Block if this source is already flagged (e.g. held-down repeats)
      if (blockedInteractions.has(id)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        return false;
      }

      // Allowed: this press is now held until its release.
      if (!e.repeat) acceptedHeld.add(id);
    }

    // 3. End of Sequence (Up/Click)
    else if (e.type === 'keyup' || e.type === 'mouseup' || e.type === 'touchend' ||
             e.type === 'click' || e.type === 'touchcancel') {

      const now = Date.now();
      const isFinalEvent = (e.type === 'keyup' || e.type === 'click' ||
                            e.type === 'touchend' || e.type === 'touchcancel');

      // Always record keyup time for rapid-press detection on the next keydown
      if (isFinalEvent) {
        lastKeyUpTimes[id] = now;
        acceptedHeld.delete(id);
      }

      // If this sequence was blocked, consume the release and clear the flag
      if (blockedInteractions.has(id)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();

        if (isFinalEvent) {
          blockedInteractions.delete(id);
        }
        return false;
      }

      // Valid short taps release normally. Bounce filtering rejects both ends
      // of a rapid repeat; swallowing only a release could strand steering,
      // charging, or a backwards-scan hold in the game.

      // Valid release: update the cooldown timer
      if (e.type === 'keyup' || e.type === 'mouseup') {
        clock.last = now;
      }
    }
  }


  window.NarbePlatform.input.capture(event => {
    // The switch router leaves typing for the field. A typed Space or Enter
    // must neither consume nor reset the switch's quiet interval.
    if (!window.NarbeSwitchInput?.isTyping?.(event)) return handleGlobalInput(event);
  });

  const api = {
    ready,
    reload() { settings = store.reload(); return getPublicState(); },
    getSettings: getPublicState,
    getSwitchPreferences: () => window.NarbeSwitchInput?.preferences(settings),
    async applySettingsCode(digits, expected) {
      await ready;
      if (!store.applySettingsCode) throw Error('Use Hub Settings');
      await store.applySettingsCode(digits, expected);
      return getPublicState();
    },
    async saveSwitchPreferences(patch) {
      await ready;
      if (!window.NarbeSwitchInput?.desktop || !store.saveSwitchPreferences) throw Error('Use Hub Settings');
      const clean = window.NarbeSwitchInput.normalizePatch(patch);
      if (!Object.keys(clean).length || Object.keys(clean).length !== Object.keys(patch).length)
        throw Error('Invalid switch settings');
      await store.saveSwitchPreferences(clean);
      return getPublicState();
    },
    previewAutoScan(value) {
      if (!window.NarbeSwitchInput?.desktop || (value !== null && typeof value !== 'boolean')) return;
      previewAuto = value;
      for (const callback of [...observers]) callback(getPublicState());
    },
    isInputReady: () => inputReady,
    acceptSwitchEdge: event => handleGlobalInput(event) !== false,
    finishCapture: () => { clock.last = Date.now(); },
    cancelSwitchEdge(code) {
      blockedInteractions.delete(code);
      acceptedHeld.delete(code);
    },
    getScanInterval: () => SCAN_SPEEDS[settings.scanSpeedIndex],
    updateSettings,
    setAutoScan: (enabled, inline) => updateSettings({ autoScan: !!enabled }, inline),
    toggleAutoScan(inline) { return this.setAutoScan(!settings.autoScan, inline); },
    setScanSpeedIndex: index => updateSettings({ scanSpeedIndex: index }),
    cycleScanSpeed() {
      const next = (settings.scanSpeedIndex + 1) % SCAN_SPEEDS.length;
      this.setScanSpeedIndex(next);
      return next;
    },
    subscribe(callback) {
      if (typeof callback === 'function' && !observers.includes(callback)) observers.push(callback);
    },
    unsubscribe(callback) { observers = observers.filter(item => item !== callback); },
    getAvailableSpeeds: () => [...SCAN_SPEEDS],
    getAvailableSensitivities: () => [...INPUT_SENSITIVITIES],
    getInputSensitivity,
    remainingSwitchDelay() {
      if (!window.NarbeSwitchInput?.tapEnabled?.()) return 0;
      const last = Math.max(clock.last, lastKeyUpTimes.Space ?? -Infinity, lastKeyUpTimes.Enter ?? -Infinity);
      return Math.max(0, Math.min(getInputSensitivity(), last + getInputSensitivity() - Date.now()));
    },
    setInputSensitivityIndex: index => updateSettings({ inputSensitivityIndex: index }),
    cycleInputSensitivity() {
      const next = (settings.inputSensitivityIndex + 1) % INPUT_SENSITIVITIES.length;
      this.setInputSensitivityIndex(next);
      return next;
    },
    resetInputState,
    isParkingEnabled: () => (previewAuto ?? settings.autoScan) && settings.parking !== 'off',
    shouldParkAfterLoop: loops => (previewAuto ?? settings.autoScan) && settings.parking === 'auto' &&
      loops >= settings.loopsBeforeParking,
    // Explicit creation only. No app is converted just by loading this file.
    // With Auto Scan and Parking on, menus open parked (see opensParked).
    createChoiceScan(options) { return opensParked(api, options); }
  };

  /**
   * Menus open parked when Auto Scan and Parking are on:
   * nothing moves until Enter starts the scan, then Parking works as set (Auto park
   * after 1-3 loops, or Park when chosen). Parking Off and Step mode are unchanged.
   *
   * A new menu is an open() without a restoreId whose choices differ from the last
   * open, or any open after the scan was suspended. Reopening the same choices (a
   * redraw, a keyboard's rows after each letter) keeps a running scan running and a
   * parked one parked; Back to a parent and pointer alignment pass a restoreId and
   * keep scanning. open(items, {startParked: true|false}) decides explicitly (the
   * choice-scan adapter does, by context key). Parking here is silent: the menu's
   * own announcement says where the player is, and the status badge shows Parked.
   * The switch adapter registers when the switch runtime is present.
   */
  function opensParked(manager, options) {
    let quiet = false, lastIds = null, interrupted = true;
    const baseSpeak = options.speak || (text => window.NarbeVoiceManager?.speak(text));
    const identify = options.getId || (item => item.id);
    const controller = window.NarbeChoiceScan.create(manager, {...options, speak: text => (quiet ? null : baseSpeak(text))});
    const raw = {open: controller.open, setSuspended: controller.setSuspended};
    function parkQuietly() {
      if (!manager.isParkingEnabled() || controller.getState().parked) return false;
      quiet = true;
      try { return controller.park(); } finally { quiet = false; }
    }
    controller.open = (items, settings = {}) => {
      const ids = (items || []).map(identify);
      const wasParked = controller.getState().parked;
      const result = raw.open(items, settings);
      const restoring = settings.restoreId !== null && settings.restoreId !== undefined;
      const isNew = !restoring && (interrupted || !lastIds || lastIds.length !== ids.length || ids.some((id, i) => id !== lastIds[i]));
      lastIds = ids;
      interrupted = false;
      const park = typeof settings.startParked === 'boolean' ? settings.startParked : isNew || (wasParked && !restoring);
      if (park) parkQuietly();
      return result;
    };
    controller.setSuspended = value => { if (value) interrupted = true; return raw.setSuspended(value); };
    controller.parkQuietly = parkQuietly;
    // Items given at creation are the first menu.
    if (options.items?.length) parkQuietly();
    return controller;
  }

  return api;
})();
