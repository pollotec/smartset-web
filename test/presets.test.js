import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LayoutDoc } from '../src/layout-file.js';
import { MAC_FUNCTION_KEYS, WINDOWS_FUNCTION_KEYS, PRESETS, applyPreset } from '../src/presets.js';
import { findKey } from '../src/keys.js';

const EXPECTED = [
  '[F1]>[F14]',
  '[F2]>[F15]',
  '{F3}>{-lctrl}{-lwin}{space}{+lwin}{+lctrl}',
  '{F4}>{-lwin}{space}{+lwin}',
  '{F5}>{-lshift}{-lwin}{4}{+lwin}{+lshift}',
  '{F6}>{-lctrl}{up}{+lctrl}',
  '[F7]>[prev]',
  '[F8]>[play]',
  '[F9]>[next]',
  '[F10]>[mute]',
  '[F11]>[vol-]',
  '[F12]>[vol+]',
  '{prtscr}>{-lwin}{x}{+lwin}',
  '{scroll}>{-lwin}{c}{+lwin}',
  '{pause}>{-lwin}{v}{+lwin}',
];

test('Mac function-key preset writes the expected lines', () => {
  const doc = new LayoutDoc('', 'qwerty');
  assert.deepEqual(applyPreset(doc, MAC_FUNCTION_KEYS), []);
  assert.equal(doc.toText(), EXPECTED.join('\n') + '\n');
});

test('preset uses only known key tokens', () => {
  for (const k of MAC_FUNCTION_KEYS.keys) {
    for (const s of k.remap ? [k.remap] : k.macro) assert.ok(findKey(s.replace(/^[-+]/, '')), s);
  }
});

test('preset replaces old assignments and keeps unrelated lines and co-trigger macros', () => {
  const text = [
    '[F1]>[a]', // replaced by the preset
    '{F3}>{x}', // plain macro: replaced
    '{lctrl}{F3}>{y}', // co-trigger macro: kept
    '{F7}>{z}', // plain macro on a key the preset remaps: removed
    '[caps]>[lctrl]', // unrelated: kept
  ].join('\n') + '\n';
  const doc = new LayoutDoc(text, 'qwerty');
  assert.deepEqual(applyPreset(doc, MAC_FUNCTION_KEYS), []);
  const out = doc.toText();
  assert.match(out, /^\[F1\]>\[F14\]$/m);
  for (const gone of ['[F1]>[a]', '{F3}>{x}', '{F7}>{z}']) assert.ok(!out.split('\n').includes(gone), gone);
  assert.match(out, /^\{lctrl\}\{F3\}>\{y\}$/m);
  assert.match(out, /^\[caps\]>\[lctrl\]$/m);
  assert.match(out, /^\{F3\}>\{-lctrl\}\{-lwin\}\{space\}\{\+lwin\}\{\+lctrl\}$/m);
  // Applying twice changes nothing.
  applyPreset(doc, MAC_FUNCTION_KEYS);
  assert.equal(doc.toText(), out);
});

test('preset works on the Dvorak file too', () => {
  const doc = new LayoutDoc('', 'dvorak');
  applyPreset(doc, MAC_FUNCTION_KEYS);
  assert.equal(doc.toText(), EXPECTED.join('\n') + '\n');
});

test('Windows function-key preset writes the expected lines', () => {
  const doc = new LayoutDoc('', 'qwerty');
  assert.deepEqual(applyPreset(doc, WINDOWS_FUNCTION_KEYS), []);
  assert.equal(doc.toText(), [
    '{F1}>{-lwin}{a}{+lwin}',
    '{F2}>{-lwin}{n}{+lwin}',
    '{F3}>{-lwin}{.}{+lwin}',
    '{F4}>{-lwin}{s}{+lwin}',
    '{F5}>{-lwin}{-lshift}{s}{+lshift}{+lwin}',
    '{F6}>{-lwin}{tab}{+lwin}',
    '[F7]>[prev]',
    '[F8]>[play]',
    '[F9]>[next]',
    '[F10]>[mute]',
    '[F11]>[vol-]',
    '[F12]>[vol+]',
    '{prtscr}>{-lctrl}{x}{+lctrl}',
    '{scroll}>{-lctrl}{c}{+lctrl}',
    '{pause}>{-lctrl}{v}{+lctrl}',
  ].join('\n') + '\n');
});

test('switching presets replaces the other platform\'s keys', () => {
  const doc = new LayoutDoc('', 'qwerty');
  applyPreset(doc, MAC_FUNCTION_KEYS);
  applyPreset(doc, WINDOWS_FUNCTION_KEYS);
  const text = doc.toText();
  assert.doesNotMatch(text, /F14|F15|space/);
  assert.equal(text.trim().split('\n').length, 15);
});

test('every preset uses known key tokens', () => {
  for (const p of PRESETS) {
    assert.ok(['mac', 'windows', 'any'].includes(p.platform));
    for (const k of p.keys) {
      for (const t of k.remap ? [k.remap] : k.macro) assert.ok(findKey(t.replace(/^[-+]/, '')), `${p.id}: ${t}`);
    }
  }
});
