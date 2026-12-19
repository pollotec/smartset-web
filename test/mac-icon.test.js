import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { renderIcon, encodePng, keyRects, iconComposer } from '../scripts/mac-icon.mjs';

test('Mac icon has transparent corners (no white border in a dark Dock)', () => {
  const n = 64;
  const px = renderIcon(n);
  const alpha = (x, y) => px[(y * n + x) * 4 + 3];
  assert.equal(alpha(0, 0), 0);
  assert.equal(alpha(n - 1, 0), 0);
  assert.equal(alpha(n / 2, 2), 0); // the margin above the tile
  assert.equal(alpha(n / 2, n / 2), 255);
  // And the PNG really stores RGBA.
  const png = encodePng(px, n, n);
  assert.equal(png[25], 6, 'colour type RGBA');
  assert.equal(inflateSync(png.subarray(41, png.length - 12 - 4)).length > 0, true);
});

test('Icon Composer icon has light and dark versions of the key shapes', () => {
  assert.ok(keyRects().length >= 38);
  const { json, layerSvg } = iconComposer();
  const doc = JSON.parse(json);
  assert.deepEqual(doc['fill-specializations'].map((s) => s.appearance ?? 'light'), ['light', 'dark']);
  assert.deepEqual(doc.groups[0].layers[0]['fill-specializations'].map((s) => s.appearance ?? 'light'), ['light', 'dark']);
  assert.match(layerSvg, /viewBox="0 0 1024 1024"/);
});
