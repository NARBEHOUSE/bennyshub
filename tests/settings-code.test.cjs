'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const codec = require('../shared/settings-code.js');

const bindings = (scan, select) => ({
  version: 1, scan: {type:'key', code:scan}, select: {type:'key', code:select}
});
const defaults = {
  scan: {
    autoScan:false, rowScanning:false, scanSpeedIndex:1, inputSensitivityIndex:0,
    parking:'off', loopsBeforeParking:2, spaceBrake:true, waitForSpeech:false,
    selectionActivation:'release', longPressShortcuts:true, repeatWhileHeld:'game',
    incrementalAimCharge:false, pressHoldShortcuts:false, switchBindings:bindings('Space', 'Enter')
  },
  display: { highlightColor:'blue', highlightStyle:'outline', textColor:'default', bgTheme:'default', uiSize:'default' },
  graphics:'high'
};
const keys = [
  'Space','Enter','Comma','Period','Slash','Backslash','Semicolon','Quote','Backquote','Minus','Equal',
  'BracketLeft','BracketRight','NumpadAdd','NumpadSubtract','NumpadMultiply','NumpadDivide','NumpadDecimal',
  ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', x=>'Key'+x),
  ...Array.from('0123456789', x=>'Digit'+x), ...Array.from('0123456789', x=>'Numpad'+x)
];
const largest = {
  scan: {
    autoScan:true, rowScanning:true, scanSpeedIndex:4, inputSensitivityIndex:3,
    parking:'auto', loopsBeforeParking:3, spaceBrake:false, waitForSpeech:true,
    selectionActivation:'press', longPressShortcuts:false, repeatWhileHeld:'once',
    incrementalAimCharge:true, pressHoldShortcuts:false, switchBindings:bindings('NumpadDecimal','NumpadDivide')
  },
  display: { highlightColor:'white', highlightStyle:'full', textColor:'white', bgTheme:'peach', uiSize:'largest' },
  graphics:'low'
};
function roundtrip(profile) {
  const code = codec.encode(profile);
  assert.match(code,/^[A-Z0-9]{2,10}$/);
  assert.equal(codec.lengthFor(code),code.length);
  assert.deepEqual(codec.decode(code),profile);
  return code;
}

test('portable settings need only the characters in a fresh Hub', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../shared/settings-code.js'),'utf8'), {window});
  const other = window.NarbeSettingsCode;
  assert.equal(roundtrip(defaults),'A5');
  assert.equal(roundtrip(largest).length,8);
  for (const settings of [defaults, largest,{...defaults,scan:{...defaults.scan,autoScan:true}}]) {
    const code=roundtrip(settings);
    assert.deepEqual(JSON.parse(JSON.stringify(other.decode(code))),settings);
    assert.equal(other.encode(settings),code);
    for(let n=0;n<code.length;n++) assert.equal(codec.decode(code.slice(0,n)),null);
    assert.equal(codec.decode(code+'A'),null);
  }
  for(const bad of [null,[],42,{},'1007','100009','a5','A5 ','A5\n','A_','99999999','Ω5','A!', 'A4']) {
    assert.equal(codec.decode(bad),null);
  }
});

test('length boundaries, unused tail and every short-code single-character error',()=>{
  const source = fs.readFileSync(require.resolve('../shared/settings-code.js'),'utf8')
    .replace('Object.freeze({encode, decode,','Object.freeze({codeAt,total,ranges,encode, decode,');
  const window={};
  vm.runInNewContext(source,{window});
  const {codeAt,total,ranges}=window.NarbeSettingsCode;
  assert.equal(total,2060090081280);
  for(const rank of [0,...ranges.flatMap(r=>[r.start,r.end-1,r.end]),total-1]){
    const code=codeAt(rank);
    assert.equal(codec.encode(codec.decode(code)),code);
    if(code.length===8) continue;
    for(let i=0;i<code.length;i++)for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'){
      if(ch!==code[i])assert.equal(codec.decode(code.slice(0,i)+ch+code.slice(i+1)),null);
    }
  }
  assert.equal(codec.decode(codeAt(total)),null);
});

test('only switch, scanning and display values are portable and option types are strict', () => {
  for (const patch of [
    {graphics:'auto'}, {display:{...defaults.display,textColor:'blue'}},
    ...[{inputSensitivityIndex:4},{scanSpeedIndex:5},{selectionActivation:'both'},{autoScan:1},{pressHoldShortcuts:1},{pressHoldShortcuts:null},
      {switchBindings:bindings('Space','Space')},{switchBindings:bindings('Escape','Enter')},
      {switchBindings:bindings('Space','NumpadEnter')},{switchBindings:{...bindings('Space','Enter'),version:2}}]
      .map(patch=>({scan:{...defaults.scan,...patch}}))
  ]) assert.throws(()=>codec.encode({...defaults,...patch}),TypeError);
  const withExtras = {
    ...defaults, ttsEnabled:false, menuVoice:17, speaker:{enabled:true}, device:'example',
    scan:{...defaults.scan,scanInterval:2000,inputSensitivity:50,_revision:15},
    display:{...defaults.display,unknown:'example'}
  };
  assert.equal(codec.encode(withExtras),codec.encode(defaults));
  assert.deepEqual(codec.decode(codec.encode(withExtras)),defaults);
});

test('press hold preference extends the original code and resets on original codes', () => {
  const press = {...defaults, scan:{...defaults.scan, selectionActivation:'press'}};
  for (const profile of [defaults, press, largest]) {
    const original = roundtrip(profile);
    const missing = {...profile.scan};
    delete missing.pressHoldShortcuts;
    assert.equal(codec.encode({...profile, scan:missing}), original);
    const enabled = roundtrip({...profile,scan:{...profile.scan,pressHoldShortcuts:true}});
    assert.equal(enabled,'AH'+original);
    assert.equal(codec.decode(original).scan.pressHoldShortcuts,false);
    for (let i=0;i<enabled.length;i++) {
      const partial=enabled.slice(0,i);
      assert.equal(codec.decode(partial),null);
      if (partial) assert.notEqual(codec.lengthFor(partial),partial.length);
    }
    assert.equal(codec.decode(enabled+'A'),null);
    assert.equal(codec.decode('AH'+enabled),null);
  }
  assert.equal(codec.maxLength,10);
  assert.equal(codec.decode('AHA4'),null);
  assert.equal(codec.decode('ahA5'),null);
  assert.equal(codec.decode('AH99999999'),null);
});

test('all 4,032 original key assignments have distinct portable codes', () => {
  const seen = new Set();
  for (const scan of keys) for (const select of keys) {
    if (scan === select) continue;
    const code = roundtrip({...defaults,scan:{...defaults.scan,switchBindings:bindings(scan,select)}});
    seen.add(code);
  }
  assert.equal(seen.size,4032);
});

const navigation = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','Insert','Delete'];
test('assigned navigation switches round trip without changing existing codes', () => {
  const input = require('../shared/switch-input.js');
  assert.equal(input.displayName('ArrowLeft'),'Left arrow');
  assert.equal(input.displayName('PageDown'),'Page Down');
  assert.equal(codec.encode({...defaults,scan:{...defaults.scan,switchBindings:bindings('KeyJ','KeyK')}}),'GMBMS');
  assert.deepEqual(codec.decode('AHGL3QC').scan.switchBindings,bindings('KeyF','KeyJ'));
  for(const key of ['Tab','Escape','Backspace','ShiftLeft','ControlLeft','Unidentified']) assert.equal(input.binding(key),undefined);
  assert.equal(codec.decode('AXGQKLU'),null,'unused extension payload');
  const seen = new Set();
  for(const key of navigation) {
    assert.equal(input.resolve(key,input.defaults),null);
    assert.equal(input.binding(key),key);
    assert.equal(input.isNavigationKey(key),true);
    const earlier = keys.concat(navigation.slice(0,navigation.indexOf(key)));
    for(const other of earlier) for(const pair of [bindings(key,other),bindings(other,key)]) {
      const prefs = input.preferences({switchBindings:pair});
      assert.equal(input.resolve(pair.scan.code,prefs),'Space');
      assert.equal(input.resolve(pair.select.code,prefs),'Enter');
      for(const held of [false,true]) {
        const profile = held ? largest : defaults;
        const code = roundtrip({...profile,scan:{...profile.scan,switchBindings:pair,pressHoldShortcuts:held}});
        assert(code.startsWith(held?'AY':'AX'));
        for(let i=1;i<code.length;i++) assert.notEqual(codec.lengthFor(code.slice(0,i)),i);
        seen.add(code);
      }
    }
  }
  assert.equal(seen.size,2740);
});

test('deterministic randomized profiles across all settings and stored hold modes', () => {
  const allKeys=keys.concat(navigation);
  let state=5141;
  function pick(list) {
    state = (Math.imul(state,1664525)+1013904223) >>> 0;
    return list[Math.floor((state/4294967296)*list.length)];
  }
  const bool=()=>pick([false,true]);
  for (let n=0;n<4000;n++) {
    const scan = pick(allKeys), select = pick(allKeys.filter(k=>k!==scan));
    const profile = {
      scan: {
        autoScan:bool(), rowScanning:bool(), scanSpeedIndex:pick([0,1,2,3,4]), inputSensitivityIndex:pick([0,1,2,3]),
        parking:pick(['off','chosen','auto']), loopsBeforeParking:pick([1,2,3]), spaceBrake:bool(), waitForSpeech:bool(),
        selectionActivation:pick(['release','press']), longPressShortcuts:bool(), repeatWhileHeld:pick(['game','once']),
        incrementalAimCharge:bool(), pressHoldShortcuts:bool(), switchBindings:n&1 ? bindings(scan,select) : defaults.scan.switchBindings
      },
      display: n&2 ? {
        highlightColor:pick(['blue','green','purple','red','yellow','white']), highlightStyle:pick(['outline','full']),
        textColor:pick(['default','green','purple','red','gold','black','white']),
        bgTheme:pick(['default','ocean','forest','sunset','midnight','rose','sky','cream','mint','lavender','peach']),
        uiSize:pick(['default','large','larger','largest'])
      } : defaults.display,
      graphics:pick(['high','standard','low'])
    };
    roundtrip(profile);
  }
});
