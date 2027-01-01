// Shared switch schema and ownership.
(function (host, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.NarbeSwitchInput = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  const key = code => Object.freeze({ type:'key', code });
  const pair = (scan, select) => Object.freeze({ version:1, scan:key(scan), select:key(select) });
  const defaults = Object.freeze({
    selectionActivation:'release', longPressShortcuts:true, repeatWhileHeld:'game', incrementalAimCharge:false, pressHoldShortcuts:false,
    switchBindings:pair('Space','Enter')
  });
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const fields = (value, names) => record(value) && Object.keys(value).length === names.length &&
    names.every(name => Object.hasOwn(value,name));
  const family = code => code === 'NumpadEnter' ? 'Enter' : code;
  // A navigation key is a switch only after an explicit assignment.
  const navigation = Object.freeze({
    ArrowLeft:'Left arrow', ArrowRight:'Right arrow', ArrowUp:'Up arrow', ArrowDown:'Down arrow',
    Home:'Home', End:'End', PageUp:'Page Up', PageDown:'Page Down', Insert:'Insert', Delete:'Delete'
  });
  const isNavigationKey = code => Object.hasOwn(navigation, code);
  const names = Object.freeze({
    ...navigation,
    Space:'Spacebar', Enter:'Return (Enter)', Comma:'Comma', Period:'Period', Slash:'Slash',
    Backslash:'Backslash', Semicolon:'Semicolon', Quote:'Quote', Backquote:'Backtick',
    Minus:'Minus', Equal:'Equals', BracketLeft:'Left bracket', BracketRight:'Right bracket',
    NumpadAdd:'Number pad plus', NumpadSubtract:'Number pad minus',
    NumpadMultiply:'Number pad multiply', NumpadDivide:'Number pad divide', NumpadDecimal:'Number pad decimal'
  });
  function displayName(code) {
    const id = family(code);
    return Object.hasOwn(names,id) ? names[id] : id?.replace(/^(Key|Digit)/,'').replace(/^Numpad/,'Number pad ') || '';
  }
  function binding(value) {
    if (!fields(value,['type','code']) || value.type !== 'key' || typeof value.code !== 'string') return;
    const id = family(value.code);
    if (Object.hasOwn(names,id) || /^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(id)) return id;
  }
  function normalizePatch(raw) {
    const result = {};
    if (!record(raw)) return result;
    for (const name of Object.keys(defaults)) {
      if (!Object.hasOwn(raw,name)) continue;
      const v = raw[name];
      if (name === 'switchBindings') {
        if (!fields(v,['version','scan','select']) || v.version !== 1) continue;
        const scan = binding(v.scan), select = binding(v.select);
        if (scan && select && scan !== select) result[name] = pair(scan,select);
      } else if (name === 'selectionActivation' ? ['press','release'].includes(v)
        : name === 'repeatWhileHeld' ? ['game','once'].includes(v) : typeof v === 'boolean') {
        result[name] = v;
      }
    }
    return result;
  }
  function preferences(raw) { return Object.freeze({ ...defaults, ...normalizePatch(raw) }); }

  // The caller supplies an accepted edge and the eligible owner. Keep sensitivity
  // in the existing guard (or the race's independent player filters).
  function createObserver() {
    let sequence = 0;
    const live = new Map(), rejected = new Set();
    function cancel(code) {
      if (code) live.delete(code);
      else live.clear();
    }
    function observe(event, state = {}) {
      const {type,code,at} = event;
      if (type === 'cancel' || type === 'blur' || type === 'disconnect') {
        cancel(type === 'blur' ? undefined : code);
        return [];
      }
      if (!['Space','Enter','NumpadEnter'].includes(code) || !Number.isFinite(at)) return [];
      const role = state.role || (code === 'Space' ? 'scan' : 'select');
      const {owner,generation,player,target} = state;
      const previous = live.get(code);
      if (type === 'keyup' && rejected.delete(code)) return [];
      if (!owner || generation == null || state.ready === false || state.excluded ||
          state.accepted === false || event.isComposing || !['scan','select'].includes(role)) {
        cancel(code);
        if (type === 'keydown' && !event.repeat) rejected.add(code);
        return [];
      }
      const predict = (p,action,edge) => action ? [{
        token:p.token, code, role:p.role, owner:p.owner, generation:p.generation,
        player:p.player, target:p.target, action, edge, at
      }] : [];
      if (type === 'keydown') {
        if (previous || event.repeat || rejected.has(code)) return [];
        for (const p of live.values()) {
          if (p.owner===owner && p.player===player && p.role===role) {
            rejected.add(code);
            return [];
          }
        }
        const p = { owner,generation,player,role,target,at,token:++sequence,
          up:state.up, hold:state.hold, holdMs:state.holdMs, held:false };
        live.set(code,p);
        return predict(p,state.down,'down');
      }
      if (!previous || !['tick','keyup'].includes(type)) return [];
      const p = previous;
      const matches = p.owner === owner && p.generation === generation && p.player === player &&
        p.role === role && p.target === target && at >= p.at;
      if (type === 'keyup' || !matches) {
        live.delete(code);
        return matches && !p.held ? predict(p,p.up,'up') : [];
      }
      if (!p.held && p.hold && p.holdMs > 0 && at-p.at >= p.holdMs) {
        p.held = true;
        return predict(p,p.hold,'hold');
      }
      return [];
    }
    return Object.freeze({ observe, cancel });
  }
  function resolve(code, prefs) {
    const id = family(code), { scan, select } = prefs.switchBindings;
    if (id === scan.code) return 'Space';
    if (id === select.code) return 'Enter';
    return null;
  }
  return Object.freeze({ normalizePatch, preferences, createObserver, defaults, resolve, displayName, isNavigationKey,
    binding:code=>binding({type:'key',code}) });
});
