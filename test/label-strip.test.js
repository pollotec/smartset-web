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
  // Function-key presets label the strip; layout presets (Colemak…) don't touch the function keys.
  for (const p of PRESETS.filter((x) => x.platform !== 'any')) for (const k of p.keys) assert.ok(ICONS[k.icon], `${p.id} F${k.pos}: ${k.icon}`);
});

test('defaults print at 100% the same size as the first measurements at 110%', () => {
  assert.equal(DEFAULT_STRIP.scale, 100);
  const first = stripSize({ iconW: 0.25, gap: 0.1875, height: 0.2, scale: 110 });
  const now = stripSize(DEFAULT_STRIP);
  assert.ok(Math.abs(now.w - first.w) < 0.001 && now.h === first.h, `${JSON.stringify(now)} vs ${JSON.stringify(first)}`);
  assert.equal(DEFAULT_STRIP.iconW + DEFAULT_STRIP.gap, 0.48125); // key spacing on the keyboard
});

test('inverted strips are white on black', () => {
  const slots = { left: STRIP_POSITIONS.left.map((i) => (i === 1 ? { icon: 'copy' } : i === 2 ? { text: 'Esc' } : null)), right: STRIP_POSITIONS.right.map(() => null) };
  const normal = pageSvg(slots, DEFAULT_STRIP).svg;
  const inv = pageSvg(slots, { ...DEFAULT_STRIP, invert: true }).svg;
  assert.match(normal, /color="#000"/);
  assert.match(inv, /<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="0.22" fill="#000"/);
  assert.match(inv, /color="#fff"/);
  assert.match(inv, /fill="#fff" text-anchor/);
  // Shapes drawn over others (the copy icon's front page) take the strip colour.
  assert.match(inv, /fill="#000" d="M8.5/);
  attrsOk(inv);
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

test('icons fill the strip height by default and follow the Icon size setting', () => {
  const slots = { left: STRIP_POSITIONS.left.map((i) => (i === 1 ? { icon: 'copy' } : null)), right: STRIP_POSITIONS.right.map(() => null) };
  const iconWidth = (opts) => +pageSvg(slots, opts).svg.match(/<svg x="[\d.]+" y="[\d.]+" width="([\d.]+)"/)[1];
  assert.equal(iconWidth(DEFAULT_STRIP), DEFAULT_STRIP.height); // 0.22″, up from 0.189″
  assert.equal(iconWidth({ ...DEFAULT_STRIP, iconSize: 80 }), 0.176);
  assert.equal(iconWidth({ ...DEFAULT_STRIP, iconSize: 500 }), DEFAULT_STRIP.iconW); // never wider than its key
});
