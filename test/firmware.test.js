import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFirmware, compareVersions, checkFirmware, featuresNeedingUpdate, checkFirmwareFile } from '../src/firmware.js';
import { LayoutDoc } from '../src/layout-file.js';

test('parseFirmware reads version.txt values', () => {
  assert.deepEqual(parseFirmware('1.0.516.us (4MB), 10/18/2017'), { version: '1.0.516', region: 'us', size: '4MB', date: '10/18/2017' });
  assert.deepEqual(parseFirmware('1.0.431_2MB.uk'), { version: '1.0.431', region: 'uk', size: '2MB', date: null });
  assert.equal(parseFirmware('1.0.521.us (2MB)').size, '2MB');
  assert.equal(parseFirmware(''), null);
});

test('compareVersions', () => {
  assert.equal(compareVersions('1.0.516', '1.0.521'), -1);
  assert.equal(compareVersions('1.0.521', '1.0.521'), 0);
  assert.equal(compareVersions('1.1.0', '1.0.999'), 1);
});

test('checkFirmware', () => {
  const r = checkFirmware('1.0.516.us (4MB), 10/18/2017');
  assert.equal(r.status, 'update');
  assert.match(r.download, /4mb-us-firmware-version-1-0-521/);
  assert.equal(checkFirmware('1.0.521.us (2MB)').status, 'current');
  assert.equal(checkFirmware('1.0.431.deu (4MB)').status, 'unknown-region');
  assert.equal(checkFirmware('').status, 'unknown');
});

test('featuresNeedingUpdate finds features the firmware lacks', () => {
  const doc = new LayoutDoc('[caps]>[escape][t&h250][lctrl]\n[a]>[hyper]\n{b}>{lmouse}\n[c]>[insert]\n', 'qwerty');
  const need = featuresNeedingUpdate({ 'qwerty.txt': doc }, '1.0.447');
  assert.deepEqual(need.map((n) => n.feature).sort(), ['hyper', 'insert', 'taphold']);
  assert.deepEqual(featuresNeedingUpdate({ 'qwerty.txt': doc }, '1.0.521'), []);
  // Unknown firmware: report everything used, so the user can check.
  assert.equal(featuresNeedingUpdate({ 'qwerty.txt': doc }, null).length, 4);
});

test('checkFirmwareFile', () => {
  const fw = parseFirmware('1.0.516.us (4MB)');
  const f = (name, size = 90000) => ({ name, size });
  assert.deepEqual(checkFirmwareFile(f('Adv2_1.0.521_4MB.us.upd'), fw), { errors: [], warnings: [] });
  assert.match(checkFirmwareFile(f('firmware.zip'), fw).errors[0], /Unzip/);
  assert.match(checkFirmwareFile(f('Adv2_1.0.521_2MB.us.upd'), fw).errors[0], /only accepts/);
  assert.match(checkFirmwareFile(f('update.upd'), fw).warnings[0], /2MB or 4MB/);
  assert.match(checkFirmwareFile(f('Adv2_1.0.447_4MB.us.upd'), fw).warnings[0], /older/);
  assert.match(checkFirmwareFile(f('x.upd', 0), fw).errors[0], /empty/);
});
