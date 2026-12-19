// Mac app icon, made from icons/icon.svg with no dependencies.
//
//   node scripts/mac-icon.mjs <folder>
//
// Writes two things into <folder>:
//  - AppIcon.iconset/  PNGs with transparent corners, for iconutil (any macOS)
//  - AppIcon.icon/     a layered Icon Composer icon. With Xcode's actool this
//                      becomes an icon macOS 26+ draws itself, switching
//                      automatically between light, dark and tinted.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const root = new URL('..', import.meta.url);
const svg = readFileSync(new URL('icons/icon.svg', root), 'utf8');

const BLUE = [0x25, 0x63, 0xeb];
const DARK_BG = [0x1c, 0x20, 0x26]; // the app's dark-mode surface
const DARK_KEYS = [0x6b, 0x9b, 0xff]; // the app's dark-mode accent

/** The key shapes from icon.svg, in its 512 grid. */
export function keyRects() {
  const dy = Number(/translate\(0 ([\d.]+)\)/.exec(svg)?.[1] || 0);
  const g = svg.slice(svg.indexOf('<g'));
  return [...g.matchAll(/<rect x='([\d.]+)' y='([\d.]+)' width='([\d.]+)' height='([\d.]+)' rx='([\d.]+)'\/>/g)]
    .map((m) => ({ x: +m[1], y: +m[2] + dy, w: +m[3], h: +m[4], r: +m[5] }));
}

const inRoundRect = (px, py, { x, y, w, h, r }) => {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
};

/**
 * The icon as RGBA pixels on Apple's grid: the 1024 canvas holds an 824 rounded
 * square, with a transparent margin and a soft shadow below it.
 */
export function renderIcon(size) {
  const k = size / 1024;
  const tile = { x: 100 * k, y: 100 * k, w: 824 * k, h: 824 * k, r: 185 * k };
  const s = (824 / 512) * k; // icon.svg units -> pixels
  const keys = keyRects().map((q) => ({ x: tile.x + q.x * s, y: tile.y + q.y * s, w: q.w * s, h: q.h * s, r: q.r * s }));
  const shadow = { ...tile, y: tile.y + 10 * k };
  const px = new Uint8Array(size * size * 4);
  const N = 4; // 4×4 samples per pixel for smooth edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let tileCov = 0, keyCov = 0, shadowCov = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const fx = x + (sx + 0.5) / N, fy = y + (sy + 0.5) / N;
          if (inRoundRect(fx, fy, tile)) {
            tileCov++;
            if (keys.some((q) => inRoundRect(fx, fy, q))) keyCov++;
          } else if (inRoundRect(fx, fy, shadow)) shadowCov++;
        }
      }
      const n = N * N;
      const a = tileCov / n;
      const kc = tileCov ? keyCov / tileCov : 0;
      const i = (y * size + x) * 4;
      if (a > 0) {
        for (let c = 0; c < 3; c++) px[i + c] = Math.round(BLUE[c] * (1 - kc) + 255 * kc);
        // Blend the edge over the shadow so the rim isn't lighter than either.
        const sa = (shadowCov / n) * 0.25;
        px[i + 3] = Math.round(255 * (a + sa * (1 - a)));
      } else if (shadowCov) {
        px[i + 3] = Math.round(255 * (shadowCov / n) * 0.25);
      }
    }
  }
  return px;
}

/** RGBA pixels -> PNG file bytes. */
export function encodePng(rgba, w, h) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const srgb = (rgb) => `srgb:${rgb.map((v) => (v / 255).toFixed(5)).join(',')},1.00000`;

/** Icon Composer document: a blue (dark: charcoal) background and a key-shapes layer. */
export function iconComposer() {
  const keys = keyRects().map((q) => `<rect x="${q.x * 2}" y="${q.y * 2}" width="${q.w * 2}" height="${q.h * 2}" rx="${q.r * 2}"/>`).join('');
  const layerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><g fill="#ffffff">${keys}</g></svg>`;
  const json = {
    'fill-specializations': [
      { value: { 'automatic-gradient': srgb(BLUE) } },
      { appearance: 'dark', value: { solid: srgb(DARK_BG) } },
    ],
    groups: [{
      layers: [{
        'image-name': 'keys.svg',
        name: 'keys',
        'fill-specializations': [
          { value: { solid: 'srgb:1.00000,1.00000,1.00000,1.00000' } },
          { appearance: 'dark', value: { solid: srgb(DARK_KEYS) } },
        ],
      }],
      shadow: { kind: 'neutral', opacity: 0.5 },
      translucency: { enabled: true, value: 0.4 },
    }],
    'supported-platforms': { squares: ['macOS'] },
  };
  return { json: JSON.stringify(json, null, 2) + '\n', layerSvg };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2];
  if (!out) throw new Error('Usage: node scripts/mac-icon.mjs <folder>');
  const set = join(out, 'AppIcon.iconset');
  mkdirSync(set, { recursive: true });
  const big = renderIcon(1024);
  const cache = new Map([[1024, big]]);
  for (const s of [16, 32, 128, 256, 512]) {
    for (const [scale, suffix] of [[1, ''], [2, '@2x']]) {
      const n = s * scale;
      if (!cache.has(n)) cache.set(n, renderIcon(n));
      writeFileSync(join(set, `icon_${s}x${s}${suffix}.png`), encodePng(cache.get(n), n, n));
    }
  }
  const icon = join(out, 'AppIcon.icon');
  mkdirSync(join(icon, 'Assets'), { recursive: true });
  const { json, layerSvg } = iconComposer();
  writeFileSync(join(icon, 'icon.json'), json);
  writeFileSync(join(icon, 'Assets', 'keys.svg'), layerSvg);
}
