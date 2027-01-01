// Shared, offline settings code. No storage, device identifiers or network calls.
(function (host, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.NarbeSettingsCode = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';

  // Portable format. Keep field order, defaults and alphabets stable across Hubs.
  const fields = [
    ['scan', 'autoScan', [false, true]],
    ['scan', 'selectionActivation', ['release', 'press']],
    ['scan', 'scanSpeedIndex', [1, 0, 2, 3, 4]],
    ['scan', 'inputSensitivityIndex', [0, 1, 2, 3]],
    ['scan', 'longPressShortcuts', [true, false]],
    ['scan', 'repeatWhileHeld', ['game', 'once']],
    ['scan', 'incrementalAimCharge', [false, true]],
    ['scan', 'rowScanning', [false, true]],
    ['scan', 'parking', ['off', 'chosen', 'auto']],
    ['scan', 'loopsBeforeParking', [2, 1, 3]],
    ['scan', 'spaceBrake', [true, false]],
    ['scan', 'waitForSpeech', [false, true]],
    ['display', 'highlightColor', ['blue', 'green', 'purple', 'red', 'yellow', 'white']],
    ['display', 'highlightStyle', ['outline', 'full']],
    ['display', 'uiSize', ['default', 'large', 'larger', 'largest']],
    ['display', 'textColor', ['default', 'green', 'purple', 'red', 'gold', 'black', 'white']],
    ['display', 'bgTheme', ['default', 'ocean', 'forest', 'sunset', 'midnight', 'rose', 'sky', 'cream', 'mint', 'lavender', 'peach']],
    [null, 'graphics', ['high', 'standard', 'low']]
  ];
  const keys = [
    'Space', 'Enter',
    ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', letter => 'Key' + letter),
    ...Array.from('0123456789', digit => 'Digit' + digit),
    ...Array.from('0123456789', digit => 'Numpad' + digit),
    'Comma', 'Period', 'Slash', 'Backslash', 'Semicolon', 'Quote', 'Backquote',
    'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'NumpadAdd', 'NumpadSubtract',
    'NumpadMultiply', 'NumpadDivide', 'NumpadDecimal'
  ];
  // Freeze the original 64 keys and their ranks. For each new key, append
  // its pairings with all earlier keys in both directions. Each extension
  // reuses the existing payload format in its own prefix range.
  const addedKeys = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','Insert','Delete'];
  const addedPairs = [];
  const earlier = keys.slice();
  for (const code of addedKeys) {
    for (const other of earlier) addedPairs.push([code, other], [other, code]);
    earlier.push(code);
  }
  function pairRank(pair) {
    // Skip the Scan key in the Select list so collisions are impossible.
    if (pair?.version !== 1 || pair.scan?.type !== 'key' || pair.select?.type !== 'key' ||
        pair.scan.code === pair.select.code) throw new TypeError('Invalid switch bindings');
    const scan = keys.indexOf(pair.scan.code), select = keys.indexOf(pair.select.code);
    if (scan >= 0 && select >= 0) {
      return {extended:false, index:scan * (keys.length - 1) + (select > scan ? select - 1 : select)};
    }
    const index = addedPairs.findIndex(([a,b]) => a === pair.scan.code && b === pair.select.code);
    if (index < 0) throw new TypeError('Invalid switch bindings');
    return {extended:true, index};
  }
  function pairAt(value, extended) {
    const scan = Math.floor(value / (keys.length - 1));
    const offset = value % (keys.length - 1);
    const [a,b] = extended ? addedPairs[value] : [keys[scan], keys[offset >= scan ? offset + 1 : offset]];
    return {
      version: 1,
      scan: { type: 'key', code: a },
      select: { type: 'key', code: b }
    };
  }

  // counts[n][k] counts assignments of the first n fields with exactly k
  // changes. Either the last field kept its default, or it changed to one
  // of its other values. Only this small table is needed, not the profiles.
  const counts = [[1]];
  for (const [, , choices] of fields) {
    const prev = counts[counts.length - 1];
    counts.push(Array.from({length:prev.length + 1}, (_, k) =>
      (prev[k] || 0) + (prev[k - 1] || 0) * (choices.length - 1)));
  }

  // A custom button pair has 4,031 possibilities. Give it the weight of
  // three changed fields to preserve the original storage ordering.
  const customPairs = keys.length * (keys.length - 1) - 1;
  const bands = [];
  let total = 0;
  for (let cost = 0; cost <= fields.length + 3; cost++) {
    for (const remapped of [false, true]) {
      const changes = cost - (remapped ? 3 : 0);
      const width = counts[fields.length][changes];
      if (!width) continue;
      const end = total + width * (remapped ? customPairs : 1);
      bands.push({ changes, remapped, start:total, end });
      total = end;
    }
  }

  // Each short prefix fixes the total length. The last character checks for
  // entry mistakes. Avoid O/0 and I/1 in these common, shorter codes.
  const short = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const full = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const shortPrefixes = ['A', 'BCD', 'EF', 'G', 'H', 'J'];
  const longPrefixes = [...full].filter(ch => !shortPrefixes.join('').includes(ch)).join('');
  // A5 is the only original code beginning with A. AH therefore marks
  // hold shortcuts without changing a single existing code or checksum.
  const holdsPrefix = 'AH';
  const extendedPrefix = 'AX', extendedHoldsPrefix = 'AY';
  if (addedPairs.length > customPairs + 1) throw Error('Switch code range exhausted');
  function prefixOf(code) {
    return [holdsPrefix, extendedPrefix, extendedHoldsPrefix].find(p => code.startsWith(p)) || '';
  }
  const maxLength = 8 + holdsPrefix.length;
  let start = 0;
  const ranges = shortPrefixes.map((prefixes, width) => {
    const size = 32 ** width;
    const range = { prefixes, width, size, start, end:start + prefixes.length * size };
    start = range.end;
    return range;
  });
  // The remaining 27 prefixes and seven base-36 places cover the entire
  // remaining range. Eight characters leave no room for a check character.
  const block = 36 ** 7;
  if (total > start + longPrefixes.length * block) throw Error('Settings code capacity exceeded');

  // Entry passes the whole partial code. A prefix needs one more character
  // before the length of its original-format payload is known.
  function lengthFor(code) {
    if (typeof code !== 'string') return 0;
    const offset = prefixOf(code).length;
    const first = code[offset];
    if (typeof first !== 'string' || first.length !== 1 || !full.includes(first)) return 0;
    const range = ranges.find(r => r.prefixes.includes(first));
    return offset + (range ? range.width + 2 : 8);
  }
  function check(text) {
    let value = 7;
    for (const ch of text) value = (value * 13 + short.indexOf(ch)) % 32;
    return short[value];
  }
  function write(value, width, alphabet) {
    let result = '';
    for (let i = 0; i < width; i++) {
      result = alphabet[value % alphabet.length] + result;
      value = Math.floor(value / alphabet.length);
    }
    return result;
  }
  function read(text, alphabet) {
    let result = 0;
    for (const ch of text) {
      const digit = alphabet.indexOf(ch);
      if (digit === -1) return -1;
      result = result * alphabet.length + digit;
    }
    return result;
  }
  function codeAt(value) {
    const r = ranges.find(r => value < r.end);
    if (r) {
      const offset = value - r.start;
      const text = r.prefixes[Math.floor(offset / r.size)] + write(offset % r.size, r.width, short);
      return text + check(text);
    }
    const offset = value - start;
    return longPrefixes[Math.floor(offset / block)] + write(offset % block, 7, full);
  }
  function rankOf(code) {
    if (typeof code !== 'string' || !/^[A-Z0-9]{2,8}$/.test(code) || lengthFor(code[0]) !== code.length) return -1;
    const r = ranges.find(r => r.prefixes.includes(code[0]));
    if (!r) return start + longPrefixes.indexOf(code[0]) * block + read(code.slice(1), full);
    const payload = read(code.slice(1, -1), short);
    if (payload < 0 || check(code.slice(0, -1)) !== code[code.length - 1]) return -1;
    return r.start + r.prefixes.indexOf(code[0]) * r.size + payload;
  }

  function encode(settings) {
    let changes = 0, rank = 0;
    for (let i = 0; i < fields.length; i++) {
      const [section, name, choices] = fields[i];
      const source = section ? settings?.[section] : settings;
      const choice = choices.indexOf(source?.[name]);
      if (choice < 0) throw new TypeError('Invalid setting ' + name);
      if (choice === 0) continue;
      // Skip profiles that keep this field, then earlier nondefault values.
      rank += (counts[i][changes + 1] || 0) + (choice - 1) * counts[i][changes];
      changes++;
    }
    const {index:pair, extended} = pairRank(settings.scan.switchBindings);
    const band = bands.find(item => item.changes === changes && item.remapped === (pair > 0));
    const value = band.start + (pair ? rank * customPairs + pair - 1 : rank);
    const holds = settings.scan.pressHoldShortcuts;
    if (holds !== undefined && typeof holds !== 'boolean') throw new TypeError('Invalid setting pressHoldShortcuts');
    const prefix = extended ? (holds ? extendedHoldsPrefix : extendedPrefix) : (holds ? holdsPrefix : '');
    return prefix + codeAt(value);
  }

  function decode(code) {
    if (typeof code !== 'string') return null;
    const prefix = prefixOf(code);
    const extended = prefix === extendedPrefix || prefix === extendedHoldsPrefix;
    const holds = prefix === holdsPrefix || prefix === extendedHoldsPrefix;
    const value = rankOf(code.slice(prefix.length));
    if (value < 0 || value >= total) return null;
    const band = bands.find(item => value < item.end);
    let rank = value - band.start, changes = band.changes;
    const pair = band.remapped ? 1 + rank % customPairs : 0;
    if (band.remapped) rank = Math.floor(rank / customPairs);
    if (extended && pair >= addedPairs.length) return null;
    const result = { scan:{switchBindings:pairAt(pair, extended), pressHoldShortcuts:holds}, display:{} };
    for (let i = fields.length - 1; i >= 0; i--) {
      const [section, name, choices] = fields[i];
      const target = section ? result[section] : result;
      const unchanged = counts[i][changes] || 0;
      let choice = 0;
      if (rank >= unchanged) {
        rank -= unchanged;
        changes--;
        const width = counts[i][changes];
        choice = 1 + Math.floor(rank / width);
        rank %= width;
      }
      target[name] = choices[choice];
    }
    return result;
  }

  return Object.freeze({encode, decode, lengthFor, maxLength});
});
