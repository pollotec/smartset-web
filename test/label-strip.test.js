import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS, iconSvg } from '../src/icons.js';
import { pageSvg, stripSize, DEFAULT_STRIP, STRIP_POSITIONS, PAGES } from '../src/label-strip.js';
import { PRESETS } from '../src/presets.js';

const attrsOk = (svg) => {
  // No element may repeat an attribute (that makes the SVG file unreadable).
  for (const tag of svg.match(/<[a-z][^>]*>/gi)) {
    const names = [...tag.matchAll(/\s([a-z-]+)=/gi)].map((m) => m[1]);
    assert.equal(new Set(names).size, names.length, `duplicate attribute in ${tag}`);
  }
};

test('every icon is well-formed and every preset key has a known icon', () => {
  for (const id of Object.keys(ICONS)) attrsOk(iconSvg(id));
  for (const p of PRESETS) for (const k of p.keys) assert.ok(ICONS[k.icon], `${p.id} F${k.pos}: ${k.icon}`);
});

test('default strip matches the measured layout: 0.25in keys, 3/16in gaps, 0.20in tall, at 110%', () => {
  const s = stripSize(DEFAULT_STRIP);
  assert.equal(s.h, 0.22);
  assert.equal(s.w, +((9 * 0.25 + 8 * 0.1875 + 0.1875) * 1.1).toFixed(4));
});

test('pageSvg draws both strips at true size and escapes text', () => {
  const slots = { left: STRIP_POSITIONS.left.map((i) => (i === 1 ? { icon: 'mute' } : null)), right: STRIP_POSITIONS.right.map((i) => (i === 9 ? { text: '<&>' } : null)) };
  const { svg, fits } = pageSvg(slots, DEFAULT_STRIP);
  assert.ok(fits);
  assert.match(svg, /width="6in" height="4in" viewBox="0 0 6 4"/);
  assert.match(svg, /&lt;&amp;&gt;/);
  assert.doesNotMatch(svg, /var\(/);
  attrsOk(svg);
  assert.equal(pageSvg(slots, { ...DEFAULT_STRIP, copies: 20 }).fits, false);
  assert.ok(pageSvg(slots, { ...DEFAULT_STRIP, page: 'letter', copies: 6 }).fits);
  assert.ok(PAGES.a4);
});
