// Printable label strips that go under the Advantage2's function keys: one for
// the left half (Esc, F1–F8) and one for the right (F9–F12, Print Screen,
// Scroll Lock, Pause, Keypad, Progrm). Output is an SVG drawn in inches, so it
// prints at its true size and can be edited in Inkscape, Illustrator, Affinity,
// Figma or Canva.

import { ICONS } from './icons.js';

export const STRIP_POSITIONS = {
  left: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  right: [9, 10, 11, 12, 13, 14, 15, 16, 17],
};

/**
 * Defaults that fit a real Advantage2: keys 0.48125″ apart. (These are the first
 * measurements, 0.25″ keys, 3/16″ gaps and a 0.20″ strip, printed at 110%.)
 */
export const DEFAULT_STRIP = {
  iconW: 0.275, // inches per key
  gap: 0.20625, // between keys
  height: 0.22, // whole strip
  scale: 100, // percent: print at the printer's default, actual size
  iconSize: 100, // percent of the strip height (the icons keep their own small margin inside)
  invert: false, // true: white icons on a black strip
  page: 'label-4x6',
  copies: 1,
  outline: true,
  ruler: true,
};

export const PAGES = {
  'label-4x6': { w: 6, h: 4, label: '4×6″ shipping label' },
  letter: { w: 8.5, h: 11, label: 'US Letter sticker sheet' },
  a4: { w: 8.27, h: 11.69, label: 'A4 sticker sheet' },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v) => +v.toFixed(4);

/** Size of one strip, in inches, after scaling. */
export function stripSize(opts, count = 9) {
  const k = opts.scale / 100;
  const pad = opts.gap / 2;
  return { w: n((count * opts.iconW + (count - 1) * opts.gap + 2 * pad) * k), h: n(opts.height * k) };
}

/**
 * One strip as SVG elements, with its top-left corner at (x, y) inches.
 * @param {Array<{icon?:string,text?:string}|null>} slots
 */
function strip(slots, opts, x, y) {
  const k = opts.scale / 100;
  const cell = opts.iconW * k;
  const gap = opts.gap * k;
  const pad = gap / 2;
  const { w, h } = stripSize(opts, slots.length);
  const bg = opts.invert ? '#000' : '#fff';
  const ink = opts.invert ? '#fff' : '#000';
  const out = [`<rect x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" fill="${bg}"${opts.outline ? ' stroke="#9aa3af" stroke-width="0.006"' : ''}/>`];
  slots.forEach((s, i) => {
    if (!s) return;
    const cx = x + pad + i * (cell + gap) + cell / 2;
    const cy = y + h / 2;
    if (s.icon && ICONS[s.icon]) {
      const size = Math.min(cell, h * (opts.iconSize ?? 100) / 100);
      out.push(`<svg x="${n(cx - size / 2)}" y="${n(cy - size / 2)}" width="${n(size)}" height="${n(size)}" viewBox="0 0 24 24" color="${ink}">${ICONS[s.icon].svg.replace(/var\(--label-bg, #fff\)/g, bg)}</svg>`);
    } else if (s.text) {
      const fs = Math.min(h * 0.55, (cell + gap * 0.8) / Math.max(2.2, s.text.length * 0.56));
      out.push(`<text x="${n(cx)}" y="${n(cy)}" font-size="${n(fs)}" font-family="Helvetica, Arial, sans-serif" font-weight="600" fill="${ink}" text-anchor="middle" dominant-baseline="central">${esc(s.text)}</text>`);
    }
  });
  return out.join('');
}

/**
 * A whole printable page: left and right strips (times `copies`), each with a
 * caption outside the cut line, and a 1-inch ruler to check the print scale.
 * @param {{left: Array, right: Array}} slots
 * @returns {{svg: string, w: number, h: number, fits: boolean, content: {top: number, bottom: number}}}
 */
export function pageSvg(slots, opts) {
  const page = PAGES[opts.page] || PAGES['label-4x6'];
  const L = stripSize(opts, slots.left.length);
  const R = stripSize(opts, slots.right.length);
  // Captions are solid black and at least 9 pt: thermal printers turn grey and tiny text into dots.
  const capH = 0.2;
  const ink = '#000';
  const pairH = capH + L.h + 0.2 + capH + R.h;
  const between = 0.35;
  const copies = Math.max(1, Math.min(20, opts.copies | 0));
  const rulerH = opts.ruler ? 0.45 : 0;
  const totalH = copies * pairH + (copies - 1) * between + rulerH;
  const maxW = Math.max(L.w, R.w);
  const x0 = (page.w - maxW) / 2;
  let y = Math.max(0.25, (page.h - totalH) / 2);
  const top = y;
  const caption = (text, yy) => `<text x="${n(x0)}" y="${n(yy + capH - 0.05)}" font-size="0.13" font-family="Helvetica, Arial, sans-serif" font-weight="600" fill="${ink}">${esc(text)}</text>`;
  const parts = [];
  for (let c = 0; c < copies; c++) {
    parts.push(caption('Advantage2 · left function keys (Esc–F8)', y));
    parts.push(strip(slots.left, opts, x0, y + capH));
    y += capH + L.h + 0.2;
    parts.push(caption('Advantage2 · right function keys (F9–Progrm)', y));
    parts.push(strip(slots.right, opts, x0, y + capH));
    y += capH + R.h + between;
  }
  let bottom = y - between; // bottom of the last strip
  if (opts.ruler) {
    const ry = y - between + 0.2;
    bottom = ry + 0.14;
    parts.push(`<path d="M${n(x0)} ${n(ry)}v0.12M${n(x0)} ${n(ry + 0.06)}h1M${n(x0 + 1)} ${n(ry)}v0.12" stroke="${ink}" stroke-width="0.012" fill="none"/>`);
    parts.push(`<text x="${n(x0 + 1.08)}" y="${n(ry + 0.1)}" font-size="0.11" font-family="Helvetica, Arial, sans-serif" fill="${ink}">← should measure exactly 1 inch. If not, adjust Scale.</text>`);
  }
  const fits = maxW <= page.w - 0.2 && totalH <= page.h - 0.2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${page.w}in" height="${page.h}in" viewBox="0 0 ${page.w} ${page.h}">`
    + `<title>Advantage2 function key labels</title><rect width="${page.w}" height="${page.h}" fill="#fff"/>${parts.join('')}</svg>`;
  // content: where the drawing is (captions to ruler), so a preview can crop to it.
  return { svg, w: page.w, h: page.h, fits, content: { top: n(top), bottom: n(Math.min(page.h, bottom)) } };
}
