// The Hub and standalone apps load this before app listeners.
(function install(win) {
  'use strict';
  const base = win.NarbeSwitchInput;
  if (!base || base.desktop) return;
  // Only player pages opt in. Editors and external sites own their own input.
  const switchOnly = !!document.documentElement?.hasAttribute?.('data-switch-only');
  // A tab into the page from browser chrome need not deliver a keydown
  // here. Leave buttons focusable by the scanner, touch and pointer only.
  if (switchOnly && win.MutationObserver) {
    const stops='a[href],button,input,select,textarea,iframe,[contenteditable=true],[tabindex],summary,audio[controls],video[controls]';
    function exclude(el){ if(el.tabIndex>=0)el.tabIndex=-1; }
    function prepare(node){
      if(node.nodeType!==1)return;
      if(node.matches(stops))exclude(node);
      if(node.childElementCount)node.querySelectorAll(stops).forEach(exclude);
    }
    prepare(document.documentElement);
    new win.MutationObserver(changes=>{
      for(const change of changes){
        if(change.type==='attributes')exclude(change.target);
        else change.addedNodes.forEach(prepare);
      }
    }).observe(document.documentElement,{childList:true,subtree:true,attributeFilter:['tabindex']});
  }
  const choices = new Set(), down = new Map(), discarded = new Set();
  const raceUp = new Map();
  const manager = () => win.NarbeScanManager;
  const prefs = () => manager()?.getSwitchPreferences?.() || base.defaults;
  const label = role => base.displayName(prefs().switchBindings[role]?.code);
  const currentChoice = () => [...choices].reverse().find(c=>c.active());
  const isNeutral = () => down.size === 0;
  const tapEnabled = () => {
    const p = prefs();
    return p.selectionActivation === 'press' || !p.longPressShortcuts;
  };
  // Labels are derived from the active bindings whenever a surface is drawn.
  // Do not infer button names from the native events aliased below.
  function hints() {
    const p = prefs(), settings = manager()?.getSettings?.() || {};
    const auto = !!settings.autoScan, brake = auto && !!settings.spaceBrake;
    const tap = tapEnabled(), repeat = !tap && p.repeatWhileHeld !== 'once';
    return {
      scan:label('scan'), select:label('select'), auto, tap, repeat, brake,
      press:p.selectionActivation === 'press', reverse:(repeat || (p.selectionActivation==='press' && !!p.pressHoldShortcuts)) && !brake,
      parking:auto && !!settings.parking && settings.parking !== 'off',
      incremental:tap && !!p.incrementalAimCharge
    };
  }
  function moveHint(h, auto) {
    return (auto ? 'The highlight moves by itself.' : h.scan + ' moves the highlight.') +
      ' ' + h.select + ' chooses.';
  }
  function autoHint(enabled) {
    const h = hints(), auto = typeof enabled === 'boolean' ? enabled : h.auto;
    return (auto ? 'Auto Scan on. One switch. ' : 'Auto Scan off. Two switches. ') + moveHint(h, auto);
  }
  function menuHint() {
    const h = hints();
    return moveHint(h, h.auto) +
      (h.parking ? ' If parked, use ' + h.select + ' to start scanning.' : '') +
      (h.reverse ? ' Hold ' + h.scan + ' to go back.' : '');
  }
  let charge;
  let dispatchingSwitch = false;
  let liveAction;
  // A game can own a non-menu action for one phase (e.g. stopping a
  // wheel). Never carry a pending release into a different phase.
  function registerLiveAction(current, commit) {
    const owner = liveAction = {current,commit};
    return () => { if (liveAction === owner) liveAction = null; };
  }
  // Timed batting already has a clock, target and result. Keep the game's
  // two original actions and route a separate switch activation to each.
  function registerCharge(controller) {
    charge = controller;
    return () => { if (charge === controller) charge = null; };
  }
  // Confirm on the original control. Keep the real mode and current highlight
  // until a second independent activation, even during a long first press.
  let pending;
  function checkSettingFocus() {
    if (!pending?.scanner) return;
    if (pending.scanner !== currentChoice() || pending.scanner.identity() !== pending.identity)
      cancelSetting();
  }
  function showConfirmation(attempt) {
    const {button, message} = attempt;
    const cue = 'Tap again to turn off Auto Scan.';
    // Games can rebuild the entire row in response to the first selection.
    // Only change existing text and never replace listeners, icons or focus.
    const replace = (node, value) => {
      if (!node) return;
      const original = node.textContent;
      node.textContent = value;
      attempt.restore.push(() => {
        if (node.textContent === value) node.textContent = original;
      });
    };
    if (attempt.inline?.list?.labels?.[attempt.inline.index]) {
      // The sports menus present the same choice in Phaser and on the
      // responsive settings page. Keep both presentations in sync.
      const {list, index} = attempt.inline;
      const option = list.options[index], label = list.labels[index];
      const original = option.label;
      const update = value => {
        option.label = value;
        if (label.active) label.setText(value);
        if (list.active) list.scene?.sportsView?.sync(list);
      };
      update('Auto Scan: Tap again');
      attempt.restore.push(() => update(original));
      return;
    }
    if (attempt.inline?.drawsStatus) return;
    const control = attempt.control = button || gameControl();
    if (control) {
      const before = control.getAttribute('aria-label');
      const title = control.querySelector('.btn-title')?.textContent;
      const description = title ? title + '. ' + message : message;
      control.setAttribute('aria-label', description);
      attempt.restore.push(() => {
        if (control.getAttribute('aria-label') !== description) return;
        if (before == null) control.removeAttribute('aria-label');
        else control.setAttribute('aria-label', before);
      });
      if (button) {
        replace(button.querySelector('.pill'), attempt.caption);
        if (attempt.detail) replace(button.querySelector('.desc'), attempt.detail);
        return;
      }
      const value = control.querySelector('.val, .value, .pill, .setting-value, #setting-autoscan-value, [id="val-autoscan"]');
      if (value && !value.childElementCount) {
        replace(value, attempt.caption);
        return;
      }
      if (!control.childElementCount && /^on$/i.test(control.textContent.trim())) {
        replace(control, 'Tap again');
        return;
      }
      // A single text label may share its row with an icon.
      const walker = document.createTreeWalker(control, 4 /* SHOW_TEXT */);
      for (let text; (text = walker.nextNode());) {
        if (/auto\s*scan|switch to two switches|one switch: automatic scan/i.test(text.nodeValue)) {
          replace(text, text.nodeValue.replace(/(auto\s*scan|switch to two switches|one switch: automatic scan).*/i, cue));
          return;
        }
      }
    }
    // Canvas menus may have no DOM label. Use the existing same-origin
    // Hub title for that frame, without putting anything over the game.
    try { replace(win.frameElement?.ownerDocument?.getElementById('iframe-title'), cue); }
    catch { /* A standalone game still has the spoken instruction. */ }
  }
  function gameControl() {
    const selected = currentChoice()?.element?.();
    for (const el of [selected, document.activeElement, document.querySelector('button:hover, [role="button"]:hover')]) {
      if (!el?.isConnected || el === document.body || el.closest('[hidden]')) continue;
      if (/auto[\s_-]*scan|switch to two switches|one switch: automatic scan/i.test(el.id + ' ' + el.textContent)) return el;
    }
  }
  function endSetting(attempt, accepted) {
    if (attempt !== pending) return;
    pending = null;
    clearTimeout(attempt.timer);
    clearTimeout(attempt.feedback);
    const {control} = attempt;
    const available = !control || (control.isConnected && !control.closest('[hidden]') && !control.disabled);
    for (const restore of attempt.restore) restore();
    if (!tapHeld()) holdChoices(false);
    if (accepted && available) attempt.confirm();
  }
  function cancelSetting() {
    if (pending) endSetting(pending, false);
  }
  function confirmSetting({button, message, confirm, caption='Tap again', detail, inline, forceSpeech=false}) {
    checkSettingFocus();
    if (pending && pending.button === button) {
      endSetting(pending, true);
      return true;
    }
    cancelSetting();
    const attempt = pending = {button, message, confirm, caption, detail, inline, restore:[]};
    holdChoices(true);
    attempt.timer = setTimeout(cancelSetting, 20000);
    const feedback = () => {
      if (pending !== attempt) return;
      attempt.scanner = currentChoice();
      attempt.identity = attempt.scanner?.identity();
      showConfirmation(attempt);
      const speech = win.NarbeVoiceManager?.speak(message, forceSpeech ? {force:true, longForm:true} : undefined);
      if (forceSpeech) attempt.restore.push(() => speech?.cancel?.());
    };
    // Run after the game's own refresh and announcement of the previous value.
    if (button || inline?.list || inline?.drawsStatus) feedback();
    else attempt.feedback = setTimeout(feedback, 0);
    return true;
  }
  function confirmAutoOff(save, {button, inline}={}) {
    return confirmSetting({
      button, inline, caption:'Tap again to turn off',
      message:'Tap again to turn off Auto Scan. You’ll need two switches.',
      detail:'With Auto Scan off, use ' + label('scan') + ' to move and ' + label('select') + ' to choose.',
      confirm() {
        save();
        if (!button) win.NarbeVoiceManager?.speak('Auto Scan off. Use ' + label('scan') + ' to move.');
      }
    });
  }
  const tapHeld = () => [...down.values()].some(({adapter})=>adapter &&
    (!adapter.split || !win.NarbeDrivingTap?.split?.()));
  const holdChoices = value => { for (const choice of choices) choice.hold(value); };
  function registerChoice(choice) {
    choices.add(choice);
    if (pending || tapHeld()) choice.hold(true);
    return () => {
      choices.delete(choice);
      if (pending?.scanner === choice) cancelSetting();
    };
  }
  // A menu can enter or leave an app before its switch is released. Carry only
  // the anti-tremor timestamps across this hand-off, never a pending action.
  let cooldown = {last:-Infinity, byCode:Object.create(null)};
  try {
    if (win.parent && win.parent!==win && win.parent.location.origin===win.location.origin)
      cooldown=win.parent.NarbeSwitchInput?.cooldown || cooldown;
  } catch { /* Standalone controls keep their own clock. */ }
  const nativeField = 'textarea, input:not([type]), input:is([type=text],[type=search],[type=email],[type=tel],[type=url],[type=password],[type=number])';
  const typing = e => {
    if(e.isComposing || e.target?.isContentEditable)return true;
    if(!switchOnly)return !!e.target?.closest?.('input:not([type=button]):not([type=submit]), textarea, select, [contenteditable=true], [data-scan-exclude], [data-settings-dialog]');
    const field=e.target?.closest?.(nativeField);
    return !!field && !field.readOnly && !field.disabled;
  };
  win.NarbeSwitchInput = Object.freeze({ ...base, desktop:true, label, hints, menuHint, autoHint, registerChoice, isTyping:typing,
    tapEnabled, registerCharge, registerLiveAction, isNeutral, cooldown,
    confirmAutoOff, confirmSetting, cancelSetting, checkSettingFocus, settingPending:()=>!!pending,
    isSwitchAction:()=>dispatchingSwitch });
  const announce = (name,detail) => win.dispatchEvent(new CustomEvent(name,{detail}));
  const eat = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  const rootHasFrame = () => !!document.querySelector('.iframe-container.active');
  // For native mechanics retain the actual event, timing, repeat flag and trust.
  // Never synthesize a successful release. Lock the physical mapping on down.
  function alias(e,code) {
    if (e.code === code || (!switchOnly && e.code === 'NumpadEnter' && code === 'Enter')) return;
    const number = code === 'Space' ? 32 : 13;
    Object.defineProperties(e,{
      code:{value:code}, key:{value:code==='Space'?' ':code},
      keyCode:{value:number}, which:{value:number}, location:{value:0}
    });
  }
  function target(code,options) {
    checkSettingFocus();
    if (pending) {
      const attempt = pending;
      // In Racer's shared two-player menus both switches are Select.
      const driving = win.NarbeDrivingTap;
      return {owner:attempt, identity:()=>pending, required:driving?.menuOwner?.(),
        commit:()=>endSetting(attempt, code==='Enter' || driving?.menuSelects?.(code))};
    }
    const tap = options.selectionActivation === 'press' || !options.longPressShortcuts;
    const hub=win.NarbeHubTap;
    if (hub?.active()) return tap ? {
      owner:hub, identity:()=>hub.identity(), begin:()=>hub.down(code),
      commit:()=>hub.up(code), cancel:()=>hub.cancel()
    } : null;
    if (tap && charge?.current() && (code === 'Enter' || charge.shot?.active())) {
      const owner = charge, charging = owner.charging();
      return {owner, identity:owner.current, commit() {
        if (owner.charging() !== charging) return;
        if (owner.shot?.handle(code) || code !== 'Enter') return;
        if (charging) owner.finish();
        else owner.start();
      }};
    }
    if (tap && liveAction?.current(code) != null) {
      const owner = liveAction;
      return {owner,identity:()=>owner.current(code),commit:()=>owner.commit(code)};
    }
    const pilot=win.NarbeDrivingTap || win.NarbeBasketballTap || win.NarbeGameTap;
    if (pilot?.active(code)) {
      const role=code==='Space'?'scan':'select';
      const freeze=(frozen,cancelled=false)=>announce('narbe-tap-freeze',{code,frozen,cancelled});
      return {owner:pilot,split:!!pilot.split?.(),identity:()=>pilot.identity(code),
        begin:()=>freeze(true), commit(edge) {
          if (!win.NarbeShot?.handle(code)) announce('narbe-tap-action',{code,role,edge});
        },
        finish:cancelled=>freeze(false,cancelled)};
    }
    if (pilot?.menuActive?.() && (tap || pilot.enabled?.())) {
      return {owner:pilot,identity:()=>pilot.identity(code),required:pilot.menuOwner?.(),
        begin:()=>pilot.menuDown(code),commit:()=>pilot.menuUp(code),cancel:()=>pilot.cancelMenu()};
    }
    if (win.NarbeDrivingTap?.menuActive?.()) return null;
    const choice=currentChoice();
    const repeatableBuild = /\/build-n-(bash|ride)\//.test(location.pathname);
    const phraseAuto = location.pathname.includes('/phraseboard/') && manager().getSettings().autoScan;
    if (choice && (tap || (!phraseAuto && options.repeatWhileHeld==='once' && (repeatableBuild || code==='Space')))) {
      // Brake always freezes on down, even with release-to-confirm. In
      // regular hold mode leave its native pause-while-held shortcut intact.
      if (code==='Space' && choice.canBrake?.()) {
        if (!tap) return null;
        return {owner:choice,identity:choice.identity,begin:choice.toggleBrake,commit(){}};
      }
      return {owner:choice,identity:choice.identity,commit:()=>choice.commit(code)};
    }
    return null;
  }
  function neutral() {
    if (!pending && !tapHeld()) holdChoices(false);
    if (isNeutral()) win.NarbeHubTap?.neutral?.();
  }
  function finish(press,cancelled) {
    clearTimeout(press.shortcutTimer);
    const a=press.adapter;
    if (press.started) {
      if (cancelled && !press.committed) a?.cancel?.();
      a?.finish?.(cancelled);
    }
    neutral();
  }
  function cancelAll(reason) {
    if (reason === 'blur') cancelSetting();
    for (const [physical,p] of [...down]) {
      if (reason==='pointer' && !p.adapter) continue;
      down.delete(physical);
      discarded.add(physical);
      if (!p.adapter?.split) manager()?.cancelSwitchEdge?.(p.code);
      finish(p,true);
    }
    if (reason==='blur') win.NarbeSwitchCapture?.cancel?.();
  }
  function accept(e,press) {
    if (press.adapter.split) {
      const t=performance.now();
      if (e.type==='keyup') { raceUp.set(press.code,t); return true; }
      return t-(raceUp.get(press.code)??-Infinity) >= manager().getInputSensitivity();
    }
    return manager().acceptSwitchEdge(e);
  }
  // A down press still commits immediately. Only explicit shortcuts can
  // run later. Capture the owner before acting and its new focus afterward.
  function prepareShortcut(press,edge) {
    if (edge !== 'down' || !prefs().pressHoldShortcuts || pending || down.size !== 1) return;
    const {owner} = press.adapter, choice = currentChoice();
    if (choice && (owner === choice || owner === win.NarbeHubTap)) {
      return choice.pressShortcut?.(press.code);
    }
    if (press.code === 'Enter' && !press.adapter.split) return win.NarbeShot?.pressShortcut?.();
  }
  function scheduleShortcut(press,shortcut) {
    const {owner,identity} = press.adapter;
    const current = () => !pending && !document.hidden && down.size === 1 &&
      [...down.values()][0] === press && press.valid && prefs().pressHoldShortcuts &&
      prefs().selectionActivation === 'press' && owner === target(press.code,prefs())?.owner;
    if (!current()) return;
    let focus = identity();
    function fire() {
      if (!current() || identity() !== focus) return;
      shortcut.run();
      if (shortcut.repeat && current()) {
        focus = identity();
        press.shortcutTimer = setTimeout(fire,manager().getSettings().scanInterval || 2000);
      }
    }
    press.shortcutTimer = setTimeout(fire,shortcut.delay);
  }
  function commit(press,edge) {
    if (press.committed || !press.valid) return;
    const a=press.adapter;
    if (press.identity!==a.identity() || a.owner!==target(press.code,prefs())?.owner) return;
    press.committed=true;
    const shortcut=prepareShortcut(press,edge);
    const previous=dispatchingSwitch;
    dispatchingSwitch=true;
    try { a.commit(edge); } finally { dispatchingSwitch=previous; }
    if (shortcut) scheduleShortcut(press,shortcut);
    if (a.split && tapHeld()) holdChoices(true);
  }
  function route(e) {
    const physical=e.code;
    // Both edges must be inert even while capturing a new binding, editing
    // text or testing a settings code. Keep OS window shortcuts available.
    if(switchOnly && !e.ctrlKey && !e.altKey && !e.metaKey &&
        (physical==='Tab' || e.key==='Tab' || e.keyCode===9))return eat(e);
    const release=e.type==='keyup';
    const back = physical==='Escape' || physical==='Backspace' || physical==='BrowserBack';
    if (pending && back && (!switchOnly || win.NarbeHubTap)) {
      if (!release && !e.repeat) {
        discarded.add(physical);
        cancelSetting();
      }
      return eat(e);
    }
    const old=down.get(physical);
    if (old) {
      if (switchOnly) e.preventDefault();
      if (!release) {
        if (old.adapter || !old.valid || !e.repeat || old.once) eat(e);
        else alias(e,old.code);
        return;
      }
      down.delete(physical);
      if (!old.adapter) {
        if (!old.valid || typing(e) || rootHasFrame()) eat(e);
        else alias(e,old.code);
        neutral();
        return;
      }
      eat(e);
      alias(e,old.code);
      try {
        if (old.filtered && accept(e,old) && !typing(e) && !rootHasFrame()) commit(old,'up');
      } finally { finish(old,!old.committed); }
      return;
    }
    if (release && discarded.delete(physical)) {
      if (!win.NarbeDrivingTap?.split?.()) manager()?.finishCapture?.();
      return eat(e);
    }
    if (!release && !e.repeat) discarded.delete(physical);
    if (win.NarbeSwitchCapture?.handle(e)) return eat(e);
    if (typing(e)) return;
    const options=prefs(), code=base.resolve(physical,options);
    if (switchOnly) {
      // Leave system shortcuts to the host, never to game handlers.
      if (e.ctrlKey || e.altKey || e.metaKey) return e.stopImmediatePropagation();
      if (back && !e.shiftKey && !e.repeat &&
          (document.querySelector('[data-switch-handoff]') ||
           (win.NarbeHubTap && document.querySelector('#screen-settings .modal-overlay:not([hidden]):not(.hidden)')))) {
        // Only a warning may handle Back. Never let it navigate the browser.
        e.preventDefault();
        return;
      }
      if (!code || e.shiftKey) return eat(e);
      // A helper may have opened a pointer-only disclosure. Give the next
      // switch press back to the player without activating a choice behind it.
      if (!release && !e.repeat) {
        const helper=document.querySelector('#hub-settings[open],#companion-required[open] details[open]');
        if(helper){
          helper.open=false;
          discarded.add(physical);
          return eat(e);
        }
      }
      // A native button can still click on Enter-down or Space-up even
      // when a game only listens to the other edge. The scanner owns both.
      e.preventDefault();
    }
    if (!code) {
      // Native game handlers and focused buttons still recognize the original
      // keys. Retire both edges before they reach either path or the guard.
      if (base.resolve(physical,base.defaults)) eat(e);
      return;
    }
    if (rootHasFrame() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (release || e.repeat) {
      // A release can arrive in a different document from its down. Rearm
      // after the normal quiet interval, without selecting in the new owner.
      if (release && !win.NarbeDrivingTap?.split?.()) manager()?.finishCapture?.();
      return eat(e);
    }
    // A second physical press ends any pending shortcut on the first.
    for (const p of down.values()) clearTimeout(p.shortcutTimer);
    const ready=manager()?.isInputReady?.();
    const duplicate=[...down.values()].some(p=>p.code===code);
    if (!ready || duplicate) {
      down.set(physical,{code,valid:false});
      return eat(e);
    }
    const adapter=target(code,options);
    const press={code,adapter,valid:true,once:options.selectionActivation==='press' ||
      !options.longPressShortcuts || options.repeatWhileHeld==='once'};
    down.set(physical,press);
    alias(e,code);
    if (!adapter) return;
    eat(e);
    if ((adapter.required && adapter.required!==code) ||
        (!adapter.split && [...down.values()].some(p=>p!==press && p.adapter && p.valid))) {
      press.valid=false;
      press.adapter=null;
      return;
    }
    press.filtered=true;
    if (!accept(e,press)) { press.valid=false; return; }
    press.identity=adapter.identity();
    press.started=true;
    if (!adapter.split) holdChoices(true);
    adapter.begin?.();
    if (options.selectionActivation==='press') commit(press,'down');
  }
  win.addEventListener('keydown',route,true);
  win.addEventListener('keyup',route,true);
  win.addEventListener('blur',()=>cancelAll('blur'));
  win.addEventListener('pagehide',()=>cancelAll('blur'));
  function cancelIfLeaving(event) {
    const control = pending?.control;
    if (control && event.target !== control && !control.contains?.(event.target)) cancelSetting();
  }
  win.addEventListener('focusin',cancelIfLeaving,true);
  // Some games rebuild the scanner at the start of a row's click handler.
  // Confirm the same live row before that rebuild can dismiss the request.
  // A click from the pointer gesture that opened it is never a second tap.
  let pointerAttempt;
  win.addEventListener('click',event=>{
    const started = pointerAttempt;
    pointerAttempt = undefined;
    cancelIfLeaving(event);
    checkSettingFocus();
    if (!pending?.control || event.button > 0) return;
    if (pending.button) {
      // A click begun before the warning cannot serve as its confirmation.
      if (event.detail && started !== pending) eat(event);
      return;
    }
    eat(event);
    if (isNeutral() && (started === pending || (started === undefined && !event.detail)))
      endSetting(pending, true);
  },true);
  win.addEventListener('pointercancel',()=>{ pointerAttempt = undefined; },true);
  win.addEventListener('pointerdown',event=>{
    cancelIfLeaving(event);
    pointerAttempt = pending || null;
    cancelAll('pointer');
  },true);
  win.addEventListener('narbe-input-cancelled',()=>cancelAll('cancel'),true);
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) cancelAll('blur'); });
})(window);
