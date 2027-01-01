/**
 * Web platform boundary. Shared managers depend on this contract, never on
 * localStorage, iframe transport, native speech, or browser key capture.
 */
window.NarbePlatform = (function () {
  'use strict';

  function peers() {
    const result = Array.from(document.querySelectorAll('iframe'), frame => frame.contentWindow).filter(Boolean);
    if (window.parent && window.parent !== window) result.push(window.parent);
    return result;
  }
  function post(peer, data) {
    try { peer.postMessage(data, window.location.origin); } catch (_) { /* closed/cross-origin frame */ }
  }
  function isSettingsHost() {
    if (window.parent === window) return true;

    // VS Code embeds a browser preview in a cross-origin viewer. A game
    // inside the Hub can read the Hub origin and never owns this operation.
    try {
      const origin = window.parent.location.origin;
      return !!origin && origin !== window.location.origin;
    } catch (error) { return error.name === 'SecurityError'; }
  }
  function checkCodeAccess(phase) {
    const panel = document.getElementById('code-settings');
    if (!isSettingsHost() || !window.NarbeSwitchInput?.desktop || !window.settingsOwnsScan?.() ||
        document.querySelector('.iframe-container.active') ||
        (phase && (panel?.hidden !== false || (phase !== 'lookup' && panel.dataset.phase !== phase))))
      throw Error('Use Hub Settings');
  }
  async function resolveSettingsCode(code) {
    checkCodeAccess('lookup');
    return window.NarbeSettingsCode.decode(code) ? code : null;
  }
  async function scanFromSettingsCode(digits, expected) {
    checkCodeAccess('saving');
    const canonical = await resolveSettingsCode(digits);
    checkCodeAccess('saving');
    const scan = canonical && window.NarbeSettingsCode.decode(canonical)?.scan;
    if (!scan || (expected && expected !== canonical)) throw Error('Invalid settings code');
    return scan;
  }
  // Normal edits can be memory-only. A settings code must report
  // a blocked browser write before the Hub switches to new controls.
  let savingCode = false;
  function saveCodePreferences(write) {
    savingCode = true;
    try { return write(); } finally { savingCode = false; }
  }
  function openSettings({ key, normalize, project = value => value, onChange }) {
    let state, disposed = false;
    function read() {
      try { return normalize(JSON.parse(window.localStorage.getItem(key) || '{}')); }
      catch (_) { return state ? { ...state } : normalize({}); }
    }
    state = read();
    function notify() { onChange?.({ ...state }); }
    const switches = key === 'narbe-scan-settings' && window.NarbeSwitchInput?.desktop
      ? window.NarbeSwitchInput : null;
    // A preview may itself be inside an editor frame. Sync saved settings,
    // never the temporary Auto Scan preview or the effective repeat override.
    const snapshot = () => switches ? { ...state } : project(state);
    function ordinarySettings(value) {
      if (!switches) return value;
      // Settings owns button assignments. A game or stale frame may only
      // change ordinary scan settings, even if it sends a whole record.
      const next = { ...value };
      for (const name of Object.keys(switches.defaults)) delete next[name];
      return { ...next, ...switches.normalizePatch(read()) };
    }
    function broadcast(except) {
      for (const peer of peers()) {
        if (peer !== except) post(peer, { type: key + '-changed', settings: snapshot() });
      }
    }
    function commit(value, source, persist = true) {
      if (disposed) return;
      const next = normalize(value);
      if (JSON.stringify(next) === JSON.stringify(state)) return;
      if (persist && savingCode) window.localStorage.setItem(key, JSON.stringify(next));
      state = next;
      if (persist && !savingCode) {
        try { window.localStorage.setItem(key, JSON.stringify(state)); } catch (_) { /* memory still works */ }
      }
      notify();
      broadcast(source);
    }
    function reload() { commit(read(), null, false); return { ...state }; }
    const storage = event => { if (event.key === key || event.key === null) reload(); };
    window.addEventListener('storage', storage);
    window.addEventListener('focus', reload);
    const visible = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', visible);
    const message = event => {
      if (event.origin !== window.location.origin || !peers().includes(event.source)) return;
      if (event.data?.type === key + '-request') {
        post(event.source, { type: key + '-changed', settings: snapshot() });
      } else if (event.data?.type === key + '-changed' && event.data.settings &&
                 typeof event.data.settings === 'object') {
        // Older pages send only their known fields. Preserve newer settings.
        commit(ordinarySettings({ ...state, ...event.data.settings }), event.source);
      }
    };
    window.addEventListener('message', message);
    if (window.parent && window.parent !== window) {
      post(window.parent, { type: key + '-request' });
    }
    return {
      readCached: () => ({ ...state }),
      save: value => { commit(ordinarySettings(value)); return { ...state }; },
      async applySettingsCode(digits, expected) {
        if (disposed || !switches) throw Error('Use Hub Settings');
        const scan = await scanFromSettingsCode(digits, expected);
        // Read storage strictly. A stale tab or failed write must leave the
        // old bindings in effect, without any intermediate mode or broadcast.
        const saved = window.localStorage.getItem(key);
        const current = normalize(saved === null ? {} : JSON.parse(saved));
        if (JSON.stringify(current) !== JSON.stringify(state)) throw Error('Settings changed. Please try again.');
        const next = normalize(scan);
        window.localStorage.setItem(key, JSON.stringify(next));
        commit(next, null, false);
        return { ...state };
      },
      async saveSwitchPreferences(patch) {
        if (disposed || !switches || !isSettingsHost() || !window.settingsOwnsScan?.() ||
            document.getElementById('switch-settings')?.hidden !== false) throw Error('Use Hub Settings');
        const clean = switches.normalizePatch(patch);
        if (!Object.keys(clean).length || Object.keys(clean).length !== Object.keys(patch).length)
          throw Error('Invalid switch settings');
        // Only announce new controls once local storage has accepted them.
        const next = normalize({ ...read(), ...clean });
        window.localStorage.setItem(key, JSON.stringify(next));
        commit(next, null, false);
        return { ...state };
      },
      reload,
      ready: Promise.resolve(),
      dispose() {
        disposed = true;
        window.removeEventListener('storage', storage);
        window.removeEventListener('focus', reload);
        document.removeEventListener('visibilitychange', visible);
        window.removeEventListener('message', message);
      }
    };
  }

  function capture(handler) {
    const listener = event => {
      if (event.target?.closest?.('[data-scan-exclude], [data-settings-dialog]')) return;
      if (document.querySelector('.iframe-container')?.classList.contains('active')) return;
      handler(event);
    };
    window.addEventListener('keydown', listener, true);
    window.addEventListener('keyup', listener, true);
    return () => {
      window.removeEventListener('keydown', listener, true);
      window.removeEventListener('keyup', listener, true);
    };
  }

  function onActivity(callback) {
    const blur = () => callback(false);
    const focus = () => callback(document.visibilityState !== 'hidden');
    const visibility = () => callback(document.visibilityState !== 'hidden');
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', visibility);
    };
  }

  function onClose(callback) {
    const close = event => { if (!event.persisted) callback(); };
    window.addEventListener('pagehide', close);
    return () => window.removeEventListener('pagehide', close);
  }

  // Say NARBE as "narby" (one word, like "Darby"), never "narb" or N-A-R-B-E. Speech only:
  // displayed names keep their spelling. Ben's PC Hub does this in its voice-manager.js;
  // the website does it here because its voice-manager.js is the Companion's exact copy.
  function sayable(text) { return String(text).replace(/\bnarbe\b/gi, 'narby'); }

  let currentSpeech = null;
  function cancelSpeech() {
    currentSpeech?.cancel();
    try { window.speechSynthesis?.cancel(); } catch (_) { /* unavailable engine */ }
  }
  function speak(text, options) {
    cancelSpeech();
    let resolveStart, resolveFinish, done = false, didStart = false;
    let deferred, startDeadline, utterance;
    const started = new Promise(resolve => { resolveStart = resolve; });
    const finished = new Promise(resolve => { resolveFinish = resolve; });
    function markStarted() {
      if (done) return;
      didStart = true;
      clearTimeout(startDeadline);
      resolveStart(true);
    }
    function finish(reason) {
      if (done) return;
      done = true;
      clearTimeout(deferred);
      clearTimeout(startDeadline);
      resolveStart(didStart);
      resolveFinish({ reason, started: didStart });
      if (currentSpeech === ticket) currentSpeech = null;
    }
    const ticket = {
      started, finished,
      cancel() {
        if (done) return;
        finish('cancelled');
        try { window.speechSynthesis?.cancel(); } catch (_) { /* unavailable engine */ }
      }
    };
    currentSpeech = ticket;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      finish('unavailable');
      return ticket;
    }
    // Keep the existing Chrome/Edge cancel-to-speak gap.
    deferred = setTimeout(() => {
      if (done) return;
      try {
        utterance = new window.SpeechSynthesisUtterance(sayable(text));
        Object.assign(utterance, options);
        utterance.onstart = markStarted;
        utterance.onend = () => { markStarted(); finish('end'); };
        utterance.onerror = () => finish('error');
        window.speechSynthesis.speak(utterance);
        startDeadline = setTimeout(() => {
          if (done || didStart) return;
          if (window.speechSynthesis.speaking) markStarted();
          else {
            finish('failed-to-start');
            try { window.speechSynthesis.cancel(); } catch (_) { /* unavailable engine */ }
          }
        }, 950); // Including the 50 ms gap, resolve failed startup within the fastest scan interval.
      } catch (_) { finish('error'); }
    }, 50);
    return ticket;
  }

  return {
    settings: { open: openSettings, resolveSettingsCode, saveCodePreferences, synchronous: true },
    input: { capture },
    lifecycle: { onActivity, onClose },
    speech: {
      getVoices() {
        try { return window.speechSynthesis?.getVoices() || []; } catch (_) { return []; }
      },
      onVoicesChanged(callback) {
        window.speechSynthesis?.addEventListener('voiceschanged', callback);
        return () => window.speechSynthesis?.removeEventListener('voiceschanged', callback);
      },
      // The shared manager releases ordinary scan labels after at most ten
      // seconds. Safety warnings must finish even at slow speech rates.
      speakWarning(text) {
        const manager = window.NarbeVoiceManager;
        const ticket = manager.speak(text, {force:true});
        const native = currentSpeech;
        if (!native) return ticket;
        const rate = Math.max(0.1, manager.getSettings().rate || 1);
        const timeoutMs = Math.ceil(String(text).length * 1000 / (8 * rate)) + 5000;
        const timer = setTimeout(() => native.cancel(), timeoutMs);
        const finished = native.finished.finally(() => clearTimeout(timer));
        return {...ticket, finished, timeoutMs};
      },
      speak, cancel: cancelSpeech
    }
  };
})();
