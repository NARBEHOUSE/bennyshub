'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../extension/manifest.json');
const { companionCandidate } = require('../scripts/build.cjs');

const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');

test('Companion setup, release guidance and active references follow the extension manifest', () => {
  const setup = read('extension-setup.html');
  const { name } = companionCandidate(setup, version);
  assert.ok(setup.includes('Download Companion ' + version + ' ZIP'), 'ZIP label');
  assert.ok(read('submission/START-HERE.md').includes(name), 'release file name');
  const checksum = 'submission/COMPANION-' + version + '-SHA256SUMS.txt';
  assert.ok(read(checksum).trim().endsWith('  dist/downloads/' + name), 'ZIP checksum record');
  assert.ok(read('.github/workflows/pages.yml').includes(checksum), 'Pages checksum');
  assert.ok(read('scripts/README.md').includes(checksum), 'documented checksum');
  for (const file of [
    'extension-setup.html', 'README.md', 'ACCESSIBILITY.md', 'extension/README.md',
    'docs/development/WEB-COMPANION.md', 'docs/testing/SWITCH-ACCESS-TESTING.md',
    'submission/START-HERE.md', 'submission/STORE-LISTING.md', 'submission/PREVIEW-DISTRIBUTION.md'
  ]) {
    // Lead with the supported release. Later references may describe older controls.
    const first = read(file).match(/Companion\s+(\d+\.\d+\.\d+(?:\.\d+)?)/i);
    assert.equal(first?.[1], version, file);
  }
});

test('storage fallback messages never prescribe an obsolete Companion package', () => {
  for (const file of ['index.html', 'data-settings.js']) {
    assert.doesNotMatch(read(file), /(?:update|latest)[^'“”"\n]{0,80}Companion\s+\d+\.\d+\.\d+/i, file);
  }
});
