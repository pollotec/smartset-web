import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LayoutDoc, parseLine, textToSteps, formatEntry } from '../src/layout-file.js';
import { StateDoc, parseVersion } from '../src/state-file.js';
import { positionToken, resolvePosition, LAYOUTS, KEYS, GEOMETRY, findKey } from '../src/keys.js';

const sample = (f) => readFileSync(new URL(`../samples/active/${f}`, import.meta.url), 'utf8');

test('every position has geometry and a known key', () => {
  for (const layout of ['qwerty', 'dvorak']) {
    for (const layer of ['top', 'kp']) {
      assert.equal(LAYOUTS[layout][layer].length, 89);
      LAYOUTS[layout][layer].forEach((t, i) => {
        assert.ok(findKey(t), `${layout}/${layer}/${i} token ${t} not in KEYS`);
        assert.ok(GEOMETRY[i], `no geometry for ${i}`);
      });
    }
  }
});

test('position tokens round-trip through resolvePosition', () => {
  for (const layout of ['qwerty', 'dvorak']) {
    for (const layer of ['top', 'kp']) {
      for (let i = 0; i < 89; i++) {
        if (i === 16 || i === 17) continue; // Keypad / Program have no token
        const t = positionToken(layout, layer, i);
        assert.deepEqual(resolvePosition(layout, t), { layer, index: i }, `${layout} ${layer} ${i} (${t})`);
      }
    }
  }
});

test('keypad layer tokens match the official app', () => {
  assert.equal(positionToken('qwerty', 'kp', 43), 'kp-a');
  assert.equal(positionToken('qwerty', 'kp', 37), 'kp7');
  assert.equal(positionToken('qwerty', 'kp', 77), 'kp-insert');
  assert.equal(positionToken('qwerty', 'kp', 3), 'menu');
  assert.equal(positionToken('dvorak', 'top', 31), "'");
});

test('sample qwerty.txt from the Kinesis repo parses and round-trips unchanged', () => {
  const text = sample('qwerty.txt');
  const doc = new LayoutDoc(text, 'qwerty');
  assert.equal(doc.toText(), text);
  const kinds = doc.entries.map((e) => e.kind);
  assert.deepEqual(kinds, ['remap', 'remap', 'remap', 'remap', 'macro', 'remap']);
  const macro = doc.entries[4];
  assert.deepEqual(macro.triggers, ['lshift', 'lctrl', 'lalt']);
  assert.equal(macro.speed, 5);
  assert.deepEqual(doc.entries[5].pos, { layer: 'kp', index: 32 });
});

test('CRLF files keep CRLF', () => {
  const text = '[caps]>[lctrl]\r\n[e]>[z]\r\n';
  const doc = new LayoutDoc(text, 'qwerty');
  assert.equal(doc.toText(), text);
  doc.setRemap('top', 33, 'x');
  assert.equal(doc.toText(), '[caps]>[lctrl]\r\n[e]>[x]\r\n');
});

test('remap, tap-and-hold and clear', () => {
  const doc = new LayoutDoc('', 'qwerty');
  doc.setRemap('top', 42, 'lctrl');
  assert.equal(doc.toText(), '[caps]>[lctrl]\n');
  doc.setTapHold('top', 42, 'escape', 200, 'lctrl');
  assert.equal(doc.toText(), '[caps]>[escape][t&h200][lctrl]\n');
  doc.setRemap('kp', 43, 'b');
  assert.equal(doc.toText(), '[caps]>[escape][t&h200][lctrl]\n[kp-a]>[b]\n');
  doc.clearBinding('top', 42);
  assert.equal(doc.toText(), '[kp-a]>[b]\n');
});

test('tap-and-hold line parses', () => {
  const e = parseLine('[caps]>[escape][t&h250][lctrl]', 'qwerty');
  assert.equal(e.kind, 'taphold');
  assert.equal(e.delay, 250);
  assert.equal(e.tap, 'escape');
  assert.equal(e.hold, 'lctrl');
});

test('unreadable lines survive a save', () => {
  const text = '[nope]>[a]\nsome junk\n[q]>[w]\n';
  const doc = new LayoutDoc(text, 'qwerty');
  assert.equal(doc.unreadable().length, 1);
  doc.setRemap('top', 31, 'z');
  assert.equal(doc.toText(), '[nope]>[a]\nsome junk\n[q]>[z]\n');
});

test('macros: write, co-triggers on keypad layer, limits', () => {
  const doc = new LayoutDoc('', 'qwerty');
  assert.equal(doc.saveMacro('top', 45, { triggers: ['lctrl'], speed: 3, steps: ['h', 'i'] }), null);
  assert.equal(doc.toText(), '{lctrl}{d}>{speed3}{h}{i}\n');
  assert.match(doc.saveMacro('top', 45, { triggers: ['lctrl'], speed: null, steps: ['x'] }), /same co-trigger/);
  doc.saveMacro('top', 45, { triggers: [], speed: null, steps: ['x'] });
  doc.saveMacro('top', 45, { triggers: ['lalt'], speed: null, steps: ['y'] });
  assert.match(doc.saveMacro('top', 45, { triggers: ['rctrl'], speed: null, steps: ['z'] }), /at most 3/);
  const kpDoc = new LayoutDoc('', 'qwerty');
  kpDoc.saveMacro('kp', 43, { triggers: ['lshift'], speed: null, steps: ['-lshift', 'a', '+lshift'] });
  assert.equal(kpDoc.toText(), '{kp-lshift}{kp-a}>{-lshift}{a}{+lshift}\n');
  const back = parseLine('{kp-lshift}{kp-a}>{-lshift}{a}{+lshift}', 'qwerty');
  assert.deepEqual(back.triggers, ['lshift']);
  assert.deepEqual(back.pos, { layer: 'kp', index: 43 });
});

test('edited macro re-serialises identically to its source', () => {
  const line = '{lshift}{lctrl}{lalt}{d}>{speed5}{a}{d}{s}{-ctrl}{d}{+ctrl}';
  const e = parseLine(line, 'qwerty');
  e.dirty = true;
  assert.equal(formatEntry(e, 'qwerty'), line);
});

test('textToSteps', () => {
  const plain = new Map(KEYS.filter((k) => k.shift).map((k) => [k.l, k.t]));
  const shifted = new Map(KEYS.filter((k) => k.shift).map((k) => [k.shift, k.t]));
  const { steps, skipped } = textToSteps('Hi AB-é', { plain, shifted });
  assert.deepEqual(steps, ['-lshift', 'h', '+lshift', 'i', 'space', '-lshift', 'a', 'b', '+lshift', 'hyphen']);
  assert.deepEqual(skipped, ['é']);
});

test('state.txt edits keep other lines', () => {
  const text = sample('state.txt');
  const s = new StateDoc(text);
  assert.equal(s.toText(), text);
  assert.equal(s.get('macro_speed'), '4');
  s.set('macro_speed', 7);
  s.set('key_click_tone', 'OFF');
  const out = s.toText();
  assert.match(out, /^macro_speed=7$/m);
  assert.match(out, /^key_click_tone=OFF$/m);
  assert.match(out, /^thumb_mode=WINDOWS$/m);
  assert.match(out, /^power_user=true$/m);
});

test('version.txt', () => {
  const v = parseVersion(sample('version.txt'));
  assert.equal(v.model, 'Advantage2 Keyboard');
  assert.equal(v.canEditSettings, true);
  assert.equal(parseVersion('Firmware version: 1.0.431.us (2MB)').canEditSettings, false);
});
