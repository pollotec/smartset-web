// Features drawn from the Advantage2 User's Manual: USB codes, "*" lines,
// file checks, Status Reports, OS advice, hotkey layouts, backups, presets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hidToken, findKey, labelFor, THUMB_MODE_POSITIONS, LAYOUTS } from '../src/keys.js';
import { LayoutDoc } from '../src/layout-file.js';
import { checkLayout, checkAll, delaySteps, knownStep } from '../src/checks.js';
import { parseStatusReport, normaliseThumbMode, detectOS, osAdvice, SHORTCUTS, TROUBLES } from '../src/guide.js';
import { hotkeyOf, layoutNames, isKnownFile } from '../src/drive.js';
import { addBackup, listBackups, deleteBackup, MAX_BACKUPS } from '../src/backups.js';
import { COLEMAK_LAYOUT, THUMB_FREE, presetsFor, applyPreset } from '../src/presets.js';
import { StateDoc } from '../src/state-file.js';

test('USB HID decimal codes stand for keys (manual 7.8)', () => {
  assert.equal(hidToken('88'), 'kpenter');
  assert.equal(hidToken('088'), 'kpenter');
  assert.equal(hidToken('04'), 'a');
  assert.equal(hidToken('30'), '1');
  assert.equal(hidToken('1'), null); // one digit is the 1 key itself
  assert.equal(findKey('1').t, '1');
  assert.equal(labelFor('88'), 'Kp Enter (USB 88)');
  const doc = new LayoutDoc('[enter]>[88]\n', 'qwerty');
  assert.equal(doc.entries[0].kind, 'remap');
  assert.deepEqual(checkLayout('qwerty.txt', doc), []);
});

test('thumb-mode keys are the 10 of manual Fig 22', () => {
  const names = (layer) => [...THUMB_MODE_POSITIONS[layer]].map((i) => LAYOUTS.qwerty[layer][i]).sort();
  assert.deepEqual(names('top'), ['lalt', 'lctrl', 'rctrl', 'rwin', 'scroll']);
  assert.deepEqual(names('kp'), ['kp=', 'lalt', 'lctrl', 'rctrl', 'rwin']);
});

test('"*" lines are kept, reported, and can be switched on and off', () => {
  const doc = new LayoutDoc('*[q]>[a]\n[w]>[b]\n', 'qwerty');
  const off = doc.disabledEntries();
  assert.equal(off.length, 1);
  assert.equal(off[0].inner.kind, 'remap');
  assert.equal(doc.unreadable().length, 0);
  assert.equal(doc.keyState('top', 31).binding, null); // Q is not remapped while off
  doc.setEnabled(off[0], true);
  assert.equal(doc.toText(), '[q]>[a]\n[w]>[b]\n');
  doc.setEnabled(doc.keyState('top', 32).binding, false);
  assert.equal(doc.toText(), '[q]>[a]\n*[w]>[b]\n');
});

test('checks find what the manual warns about, and fixes work', () => {
  const doc = new LayoutDoc([
    '[q]>[a]', '[q]>[b]', // repeated
    '{lshift}>{a}', // macro on a modifier key
    '{f12}>{d250}{a}', // invalid delay
    '{rwin}{1}>{h}{i}', // Win-only trigger
    '[w]>[A]', // capital in a remap
    '{z}>{x}', '[z]>[y]', // macro beats remap
    '[t]>[blah]', // unknown
    '{g}>{shift}{-ctrl}{d}{+ctrl}', // plain modifiers are fine (Kinesis sample)
    '*[e]>[f]',
  ].join('\n') + '\n', 'qwerty');
  const f = checkLayout('qwerty.txt', doc);
  const has = (re) => f.find((x) => re.test(x.msg));
  assert.ok(has(/set 2 times/));
  assert.equal(has(/modifier key/).level, 'error');
  assert.equal(has(/250 ms delay/).level, 'error');
  assert.ok(has(/half-second pause/));
  assert.ok(has(/lowercase a/));
  assert.ok(has(/macro plays and the remap is ignored/));
  assert.ok(has(/“blah”/));
  assert.ok(!f.some((x) => /“shift”|“-ctrl”/.test(x.msg)));
  assert.ok(has(/Turned off/));

  has(/set 2 times/).fix.apply(doc);
  has(/250 ms delay/).fix.apply(doc);
  has(/half-second pause/).fix.apply(doc);
  const out = doc.toText();
  assert.ok(!out.includes('[q]>[a]') && out.includes('[q]>[b]'));
  assert.match(out, /^\{F12\}>\{d125\}\{d125\}\{a\}$/m);
  assert.match(out, /^\{rwin\}\{1\}>\{d500\}\{escape\}\{h\}\{i\}$/m);
});

test('delay pieces and known steps', () => {
  assert.deepEqual(delaySteps(1000), ['d500', 'd500']);
  assert.deepEqual(delaySteps(750), ['d500', 'd125', 'd125']);
  assert.deepEqual(delaySteps(10), ['d125']);
  for (const s of ['-lshift', '+lshift', 'speed9', 'd125', ' ', 'kpenter', '88', 'shift']) assert.ok(knownStep(s), s);
  for (const s of ['d250', 'speed0', 'blah']) assert.ok(!knownStep(s), s);
});

test('checkAll notices macros turned off and 2MB keyboards', () => {
  const docs = { 'qwerty.txt': new LayoutDoc('{a}>{b}\n', 'qwerty') };
  const f = checkAll(docs, new StateDoc('macro_speed=0\nmacro_disable=ON\n'), { firmware: '1.0.170.us (2MB), 07/01/2017' });
  assert.equal(f.length, 3);
  assert.deepEqual(checkAll({ 'qwerty.txt': new LayoutDoc('', 'qwerty') }, new StateDoc('macro_speed=0\n'), null), []);
});

test('Status Report from the manual (Fig 21) parses', () => {
  const r = parseStatusReport([
    'Model> Advantage2',
    'Firmware> 1.0.431.us (4MB), 11/14/2017',
    'Active layout file> qwerty.txt',
    'Thumb keys mode> win',
    'Macro play speed> off=0, slow=1, normal=3, fast=9> 3',
    'Status report play speed> off=0, slow=1, normal=3, fast=4> 3',
    'Keyclick status> on',
    'Toggle tone status> on',
    'Stored macros> 0',
    'Keys remapped> 0',
  ].join('\r\n'));
  assert.deepEqual(r, {
    model: 'Advantage2', firmware: '1.0.431.us (4MB), 11/14/2017', layout: 'qwerty.txt', thumbMode: 'windows',
    macroSpeed: 3, statusSpeed: 3, keyClick: true, toggleTone: true, macros: 0, remaps: 0, powerUser: false,
  });
  assert.equal(parseStatusReport('Power user mode> on\nModel> Advantage2').powerUser, true);
  assert.equal(parseStatusReport('hello'), null);
  assert.equal(normaliseThumbMode('MAC'), 'mac');
  assert.equal(normaliseThumbMode('WINDOWS'), 'windows');
  assert.equal(normaliseThumbMode('PC'), 'pc');
});

test('OS detection and advice', () => {
  assert.equal(detectOS({ userAgentData: { platform: 'macOS' } }), 'mac');
  assert.equal(detectOS({ platform: 'Win32', userAgent: '' }), 'windows');
  assert.equal(detectOS({ platform: 'Linux x86_64', userAgent: 'X11; Linux' }), 'linux');
  assert.equal(detectOS({ platform: 'Linux', userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)' }), 'chromeos');
  assert.equal(detectOS({}), 'other');
  assert.equal(osAdvice('mac').mode, 'mac');
  assert.equal(osAdvice('mac').preset, 'mac-fkeys');
  assert.equal(osAdvice('linux').mode, 'pc');
  assert.equal(osAdvice('windows').mode, 'windows');
});

test('help content is complete', () => {
  assert.ok(SHORTCUTS.flatMap((g) => g.items).length >= 20);
  for (const t of TROUBLES) assert.ok(t.title && t.steps.length, t.id);
  const all = JSON.stringify(SHORTCUTS);
  for (const k of ['"F9","while plugging in"', '"F12","while plugging in"', '"Shift","L"', '"Shift","U"']) assert.ok(all.includes(k), k);
});

test('hotkey layout files (manual 7.6)', () => {
  assert.deepEqual(hotkeyOf('q_qwerty.txt'), { key: 'q', family: 'qwerty' });
  assert.deepEqual(hotkeyOf('5_DVORAK.TXT'), { key: '5', family: 'dvorak' });
  assert.equal(hotkeyOf('qwerty.txt'), null);
  assert.equal(hotkeyOf('qq_qwerty.txt'), null);
  assert.ok(isKnownFile('a_qwerty.txt') && isKnownFile('state.txt') && !isKnownFile('notes.txt'));
  const files = new Map([['state.txt', ''], ['z_qwerty.txt', ''], ['1_dvorak.txt', ''], ['a_qwerty.txt', '']]);
  assert.deepEqual(layoutNames(files), ['qwerty.txt', 'dvorak.txt', '1_dvorak.txt', 'a_qwerty.txt', 'z_qwerty.txt']);
});

function memoryStore() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i],
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('backups: kept, deduplicated, capped, old format still read', () => {
  const store = memoryStore();
  store.setItem('adv2-backup-100', JSON.stringify({ 'qwerty.txt': 'old' }));
  store.setItem('unrelated', 'x');
  assert.ok(addBackup({ 'qwerty.txt': 'a' }, { store, now: 200, source: 'ADVANTAGE2', reason: 'Opened' }));
  assert.equal(addBackup({ 'qwerty.txt': 'a' }, { store, now: 300 }), null); // same as newest
  const list = listBackups(store);
  assert.deepEqual(list.map((b) => b.time), [200, 100]);
  assert.equal(list[1].files['qwerty.txt'], 'old');
  assert.equal(list[0].source, 'ADVANTAGE2');
  for (let i = 0; i < MAX_BACKUPS + 5; i++) addBackup({ 'qwerty.txt': String(i) }, { store, now: 1000 + i });
  assert.equal(listBackups(store).length, MAX_BACKUPS);
  deleteBackup(listBackups(store)[0].key, store);
  assert.equal(listBackups(store).length, MAX_BACKUPS - 1);
  assert.equal(store.getItem('unrelated'), 'x');
});

test('Colemak preset moves 17 letters on QWERTY files only', () => {
  const doc = new LayoutDoc('', 'qwerty');
  assert.deepEqual(applyPreset(doc, COLEMAK_LAYOUT), []);
  const lines = doc.toText().trim().split('\n');
  assert.equal(lines.length, 17);
  for (const l of ['[e]>[f]', '[s]>[r]', '[;]>[o]', '[n]>[k]', '[k]>[e]']) assert.ok(lines.includes(l), l);
  assert.ok(presetsFor('qwerty', 'mac').includes(COLEMAK_LAYOUT));
  assert.ok(!presetsFor('dvorak', 'mac').includes(COLEMAK_LAYOUT));
});

test('thumb-free preset uses the keypad layer, in QWERTY and Dvorak', () => {
  const q = new LayoutDoc('', 'qwerty');
  applyPreset(q, THUMB_FREE);
  assert.match(q.toText(), /^\[kp-f\]>\[space\]$/m);
  assert.match(q.toText(), /^\[kp-s\]>\[bspace\]$/m);
  const d = new LayoutDoc('', 'dvorak');
  applyPreset(d, THUMB_FREE);
  assert.match(d.toText(), /^\[kp-u\]>\[space\]$/m); // Dvorak names the same physical key "u"
  assert.ok(presetsFor('dvorak', 'windows').includes(THUMB_FREE));
});
