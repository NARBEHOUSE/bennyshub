// An extra stop on the existing Pause button when Select is the only switch.
// The game calls tick only during automatic aim, never while charging a shot.
(function (win) {
  'use strict';
  function create(button, speak, refresh) {
    let elapsed = 0, remaining = 0, previousOutline = '', previousOffset = '';
    function reset() {
      elapsed = 0;
      if (remaining > 0) {
        button.style.outline = previousOutline;
        button.style.outlineOffset = previousOffset;
        remaining = 0;
        refresh?.();
      }
    }
    function after(seconds, interval) {
      elapsed += seconds;
      if (elapsed >= interval) offer();
    }
    function tick(seconds) {
      if (remaining === 0) return false;
      const prefs = win.NarbeScanManager.getSettings();
      if (!prefs.autoScan) { reset(); return false; }
      if (!win.NarbeSwitchInput.isNeutral() || document.hidden) return true;
      if (seconds >= remaining) reset();
      else remaining -= seconds;
      return true;
    }
    function offer() {
      const prefs = win.NarbeScanManager.getSettings();
      if (!prefs.autoScan || remaining || document.hidden) return;
      previousOutline = button.style.outline;
      previousOffset = button.style.outlineOffset;
      button.style.outline = '6px solid #ffe000';
      button.style.outlineOffset = '4px';
      remaining = Math.max(2, prefs.scanInterval / 1000) + (prefs.waitForSpeech ? 1 : 0);
      refresh?.();
      speak('Pause');
    }
    win.addEventListener('blur', reset);
    win.addEventListener('pointerdown', reset, true);
    win.addEventListener('narbe-input-cancelled', reset);
    return {tick, offer, after, reset, get highlighted() { return remaining > 0; }};
  }
  win.NarbeAimPause = {create};
})(window);
