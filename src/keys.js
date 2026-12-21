// Key tables for the Kinesis Advantage2, taken from the official SmartSet app
// (KinesisCorporation/SmartSetApps, Common/u_const.pas GetConfigKeys and
// Common/u_key_service.pas Get*LayerAdv2). GPL-3.0.
//
// A "token" is the text the keyboard's firmware uses inside [] or {} in the
// layout files on the v-Drive, e.g. [caps]>[lctrl].

/** @typedef {{t:string, l:string, m?:string, g:string, name?:string, pick?:boolean, macro?:boolean}} KeyDef */

const fkeys = [];
for (let i = 1; i <= 24; i++) fkeys.push({ t: `F${i}`, l: `F${i}`, g: 'Function' });

const letters = 'abcdefghijklmnopqrstuvwxyz'.split('').map((c) => ({ t: c, l: c.toUpperCase(), g: 'Letters' }));

const numbers = [
  ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'],
  ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'],
].map(([n, s]) => ({ t: n, l: n, shift: s, g: 'Numbers' }));

/** @type {KeyDef[]} */
export const KEYS = [
  ...letters,
  ...numbers,

  // Symbols (token, legend, shifted legend)
  { t: '=', l: '=', shift: '+', g: 'Symbols', name: 'Equals' },
  { t: 'hyphen', l: '-', shift: '_', g: 'Symbols', name: 'Hyphen / minus' },
  { t: '/', l: '/', shift: '?', g: 'Symbols', name: 'Slash' },
  { t: '\\', l: '\\', shift: '|', g: 'Symbols', name: 'Backslash' },
  { t: "'", l: "'", shift: '"', g: 'Symbols', name: 'Apostrophe' },
  { t: '`', l: '`', shift: '~', g: 'Symbols', name: 'Backtick / tilde' },
  { t: ';', l: ';', shift: ':', g: 'Symbols', name: 'Semicolon' },
  { t: ',', l: ',', shift: '<', g: 'Symbols', name: 'Comma' },
  { t: '.', l: '.', shift: '>', g: 'Symbols', name: 'Period' },
  { t: 'obrack', l: '[', shift: '{', g: 'Symbols', name: 'Open bracket' },
  { t: 'cbrack', l: ']', shift: '}', g: 'Symbols', name: 'Close bracket' },
  { t: 'intl-\\', l: 'Intl', g: 'Symbols', name: 'International key' },

  // Function row
  { t: 'escape', l: 'Esc', g: 'Function', name: 'Escape' },
  ...fkeys,
  { t: 'prtscr', l: 'PrtScr', g: 'Function', name: 'Print Screen' },
  { t: 'scroll', l: 'ScrLk', g: 'Function', name: 'Scroll Lock' },
  { t: 'pause', l: 'Pause', g: 'Function', name: 'Pause / Break' },

  // Navigation & editing
  { t: 'left', l: '←', g: 'Navigation', name: 'Left arrow' },
  { t: 'right', l: '→', g: 'Navigation', name: 'Right arrow' },
  { t: 'up', l: '↑', g: 'Navigation', name: 'Up arrow' },
  { t: 'down', l: '↓', g: 'Navigation', name: 'Down arrow' },
  { t: 'home', l: 'Home', g: 'Navigation' },
  { t: 'end', l: 'End', g: 'Navigation' },
  { t: 'pup', l: 'Page Up', g: 'Navigation' },
  { t: 'pdown', l: 'Page Down', g: 'Navigation' },
  { t: 'tab', l: 'Tab', g: 'Editing' },
  { t: 'caps', l: 'Caps Lock', g: 'Editing' },
  { t: 'space', l: 'Space', g: 'Editing' },
  { t: 'enter', l: 'Enter', m: 'Return', g: 'Editing' },
  { t: 'bspace', l: 'Back Space', m: 'Delete', g: 'Editing', name: 'Backspace' },
  { t: 'delete', l: 'Delete', m: 'Fwd Delete', g: 'Editing', name: 'Forward delete' },
  { t: 'insert', l: 'Insert', g: 'Editing' },

  // Modifiers
  { t: 'lshift', l: 'Left Shift', g: 'Modifiers', mod: true },
  { t: 'rshift', l: 'Right Shift', g: 'Modifiers', mod: true },
  { t: 'lctrl', l: 'Left Ctrl', g: 'Modifiers', mod: true },
  { t: 'rctrl', l: 'Right Ctrl', g: 'Modifiers', mod: true },
  { t: 'lalt', l: 'Left Alt', m: 'Left Option', g: 'Modifiers', mod: true },
  { t: 'ralt', l: 'Right Alt', m: 'Right Option', g: 'Modifiers', mod: true },
  { t: 'lwin', l: 'Left Win', m: 'Left Cmd', g: 'Modifiers', mod: true },
  { t: 'rwin', l: 'Right Win', m: 'Right Cmd', g: 'Modifiers', mod: true },
  { t: 'hyper', l: 'Hyper', g: 'Modifiers', name: 'Hyper (Shift+Ctrl+Alt+Win)', macro: false },
  { t: 'meh', l: 'Meh', g: 'Modifiers', name: 'Meh (Shift+Ctrl+Alt)', macro: false },

  // Keypad
  ...'0123456789'.split('').map((n) => ({ t: `kp${n}`, l: `Kp ${n}`, g: 'Keypad', name: `Keypad ${n}` })),
  { t: 'kp.', l: 'Kp .', g: 'Keypad', name: 'Keypad period' },
  { t: 'kpdiv', l: 'Kp /', g: 'Keypad', name: 'Keypad divide' },
  { t: 'kpmult', l: 'Kp *', g: 'Keypad', name: 'Keypad multiply' },
  { t: 'kpmin', l: 'Kp -', g: 'Keypad', name: 'Keypad minus' },
  { t: 'kpplus', l: 'Kp +', g: 'Keypad', name: 'Keypad plus' },
  { t: 'kp=', l: 'Kp =', g: 'Keypad', name: 'Keypad equals' },
  { t: 'kpenter', l: 'Kp Enter', g: 'Keypad', name: 'Keypad Enter' },
  { t: 'numlk', l: 'Num Lock', g: 'Keypad' },
  { t: 'kptoggle', l: 'Keypad Toggle', g: 'Keypad', macro: false },
  { t: 'kpshft', l: 'Kp Shift', g: 'Keypad', name: 'Keypad Shift', macro: false },
  { t: 'kpenter1', l: 'Kp Enter', g: 'Keypad', pick: false },
  { t: 'kpenter2', l: 'Kp Enter', g: 'Keypad', pick: false },

  // Media
  { t: 'mute', l: 'Mute', g: 'Media' },
  { t: 'vol-', l: 'Vol −', g: 'Media', name: 'Volume down' },
  { t: 'vol+', l: 'Vol +', g: 'Media', name: 'Volume up' },
  { t: 'play', l: 'Play/Pause', g: 'Media' },
  { t: 'prev', l: 'Prev Track', g: 'Media', name: 'Previous track' },
  { t: 'next', l: 'Next Track', g: 'Media', name: 'Next track' },

  // Mouse
  { t: 'lmouse', l: 'Left Click', g: 'Mouse', name: 'Left mouse click' },
  { t: 'mmouse', l: 'Middle Click', g: 'Mouse', name: 'Middle mouse click' },
  { t: 'rmouse', l: 'Right Click', g: 'Mouse', name: 'Right mouse click' },

  // Special
  { t: 'menu', l: 'PC Menu', g: 'Special', name: 'Menu / context menu' },
  { t: 'calc', l: 'Calc', g: 'Special', name: 'Calculator' },
  { t: 'shutdn', l: 'Shut down', g: 'Special' },
  { t: 'null', l: '∅', g: 'Special', name: 'Null (disable key)', macro: false },

  // Macro-only tokens
  { t: 'd125', l: '⏱ 125 ms', g: 'Delays', name: 'Short delay (125 ms)', pick: false, macro: true },
  { t: 'd500', l: '⏱ 500 ms', g: 'Delays', name: 'Long delay (500 ms)', pick: false, macro: true },

  // Physical positions that are not assignable actions
  { t: 'keypad', l: 'Keypad', g: 'Locked', pick: false, locked: true },
  { t: 'program', l: 'Program', g: 'Locked', pick: false, locked: true },
  { t: 'lp-tab', l: 'Pedal L', g: 'Pedals', pick: false },
  { t: 'mp-kpshf', l: 'Pedal M', g: 'Pedals', pick: false },
  { t: 'rp-kpent', l: 'Pedal R', g: 'Pedals', pick: false },
];

const byToken = new Map(KEYS.map((k) => [k.t.toLowerCase(), k]));

// The firmware also accepts a USB HID usage code in decimal in place of a
// token (manual section 7.8: [enter]>[88] or [enter]>[088] is keypad Enter).
// Two or three digits, so [1] stays the 1 key. Codes from the USB HID Usage
// Tables, Keyboard/Keypad page.
const HID = { 40: 'enter', 41: 'escape', 42: 'bspace', 43: 'tab', 44: 'space', 45: 'hyphen', 46: '=', 47: 'obrack', 48: 'cbrack',
  49: '\\', 51: ';', 52: "'", 53: '`', 54: ',', 55: '.', 56: '/', 57: 'caps', 70: 'prtscr', 71: 'scroll', 72: 'pause',
  73: 'insert', 74: 'home', 75: 'pup', 76: 'delete', 77: 'end', 78: 'pdown', 79: 'right', 80: 'left', 81: 'down', 82: 'up',
  83: 'numlk', 84: 'kpdiv', 85: 'kpmult', 86: 'kpmin', 87: 'kpplus', 88: 'kpenter', 98: 'kp0', 99: 'kp.', 100: 'intl-\\',
  101: 'menu', 103: 'kp=', 127: 'mute', 128: 'vol+', 129: 'vol-',
  224: 'lctrl', 225: 'lshift', 226: 'lalt', 227: 'lwin', 228: 'rctrl', 229: 'rshift', 230: 'ralt', 231: 'rwin' };
for (let i = 0; i < 26; i++) HID[4 + i] = String.fromCharCode(97 + i);
for (let i = 1; i <= 9; i++) HID[29 + i] = String(i);
HID[39] = '0';
for (let i = 1; i <= 12; i++) HID[57 + i] = `F${i}`;
for (let i = 13; i <= 24; i++) HID[91 + i] = `F${i}`;
for (let i = 1; i <= 9; i++) HID[88 + i] = `kp${i}`;

/** The token a USB HID decimal code stands for, e.g. "88" -> "kpenter". */
export function hidToken(code) {
  const m = /^\d{2,3}$/.exec(String(code).trim());
  return m ? HID[Number(m[0])] ?? null : null;
}

/** Look up a key by token, case-insensitive. Tolerates a leading "kp-" and USB HID codes. */
export function findKey(token) {
  if (token == null) return undefined;
  const t = String(token).toLowerCase();
  const k = byToken.get(t) || (t.startsWith('kp-') ? byToken.get(t.slice(3)) : undefined);
  if (k) return k;
  const hid = hidToken(t);
  return hid ? byToken.get(hid.toLowerCase()) : undefined;
}

/** Human label for a token, respecting Mac/Windows naming. Unknown tokens show as-is. */
export function labelFor(token, mac = false) {
  const k = findKey(token);
  if (!k) return token;
  const label = (mac && k.m) || k.l;
  return hidToken(token) && !byToken.has(String(token).toLowerCase()) ? `${label} (USB ${Number(token)})` : label;
}

/** Tokens that sit on the keypad layer without a "kp-" prefix (KeyPadException). */
export const KEYPAD_EXCEPTIONS = new Set([
  'menu', 'play', 'prev', 'next', 'calc', 'kpshft', 'mute', 'vol-', 'vol+',
  'kp0', 'kp1', 'kp2', 'kp3', 'kp4', 'kp5', 'kp6', 'kp7', 'kp8', 'kp9',
  'numlk', 'kp=', 'kpdiv', 'kpmult', 'kpmin', 'kpplus', 'kpenter1', 'kpenter2', 'kp.', 'kp-insert',
]);

export const MODIFIER_TOKENS = new Set(['lshift', 'rshift', 'lctrl', 'rctrl', 'lalt', 'ralt', 'lwin', 'rwin', 'shift', 'ctrl', 'alt', 'win']);

// ---------------------------------------------------------------------------
// Physical positions. Index = the SmartSet position number (0..88).

const QWERTY_TOP = [
  'escape', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'prtscr', 'scroll', 'pause', 'keypad', 'program',
  '=', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'hyphen',
  'tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '\\',
  'caps', 'a', 's', 'd', 'f', 'g', 'lctrl', 'lalt', 'rwin', 'rctrl', 'h', 'j', 'k', 'l', ';', "'",
  'lshift', 'z', 'x', 'c', 'v', 'b', 'bspace', 'delete', 'home', 'pup', 'enter', 'space', 'n', 'm', ',', '.', '/', 'rshift',
  '`', 'intl-\\', 'left', 'right', 'end', 'pdown', 'up', 'down', 'obrack', 'cbrack',
  'lp-tab', 'mp-kpshf', 'rp-kpent',
];

const DVORAK_DIFF = {
  31: "'", 32: ',', 33: '.', 34: 'p', 35: 'y', 36: 'f', 37: 'g', 38: 'c', 39: 'r', 40: 'l', 41: '/',
  43: 'a', 44: 'o', 45: 'e', 46: 'u', 47: 'i', 52: 'd', 53: 'h', 54: 't', 55: 'n', 56: 's', 57: '\\',
  59: ';', 60: 'q', 61: 'j', 62: 'k', 63: 'x', 70: 'b', 71: 'm', 72: 'w', 73: 'v', 74: 'z',
};

// What each position becomes on the keypad layer (same for QWERTY and Dvorak).
const KEYPAD_LAYER = {
  1: 'lwin', 2: 'ralt', 3: 'menu', 4: 'play', 5: 'prev', 6: 'next', 7: 'calc', 8: 'kpshft',
  13: 'mute', 14: 'vol-', 15: 'vol+',
  25: 'numlk', 26: 'kp=', 27: 'kpdiv', 28: 'kpmult',
  37: 'kp7', 38: 'kp8', 39: 'kp9', 40: 'kpmin',
  53: 'kp4', 54: 'kp5', 55: 'kp6', 56: 'kpplus',
  69: 'kp0', 71: 'kp1', 72: 'kp2', 73: 'kp3', 74: 'kpenter1',
  77: 'insert', 84: 'kp.', 85: 'kpenter2',
};

const DVORAK_TOP = QWERTY_TOP.map((t, i) => DVORAK_DIFF[i] ?? t);
const withKeypad = (top) => top.map((t, i) => KEYPAD_LAYER[i] ?? t);

export const LAYOUTS = {
  qwerty: { top: QWERTY_TOP, kp: withKeypad(QWERTY_TOP) },
  dvorak: { top: DVORAK_TOP, kp: withKeypad(DVORAK_TOP) },
};

/**
 * Keys that the thumb key modes change (manual Fig 22): Progrm + F5 (Mac),
 * F6 (PC) or F7 (Windows) rewrites these in the active layout, erasing any
 * custom setting on them. Per layer: thumb Ctrl/Alt/Win/Ctrl, plus Scroll
 * Lock on the top layer and keypad = on the keypad layer.
 */
export const THUMB_MODE_POSITIONS = { top: new Set([48, 49, 50, 51, 14]), kp: new Set([48, 49, 50, 51, 26]) };

/** Positions the official app does not let you remap (Keypad, Program). */
export const LOCKED_POSITIONS = new Set([16, 17]);
/** Positions that cannot trigger a macro (the modifier keys). */
export const NO_MACRO_POSITIONS = new Set([48, 49, 50, 51, 58, 75]);

/**
 * The token written to the file for a position on a layer, e.g. "a" on the
 * top layer, "kp-a" or "kp7" on the keypad layer.
 */
export function positionToken(layout, layer, index) {
  const t = LAYOUTS[layout][layer][index];
  if (layer === 'top') return t;
  return KEYPAD_EXCEPTIONS.has(t.toLowerCase()) ? t : `kp-${t}`;
}

/**
 * Inverse of positionToken: which layer and index a token in the file refers
 * to. Returns null when the token names no position on this layout.
 */
export function resolvePosition(layout, token) {
  let t = String(token).toLowerCase();
  let layer = 'top';
  if (t.startsWith('kp-') || KEYPAD_EXCEPTIONS.has(t)) {
    layer = 'kp';
    if (t.startsWith('kp-')) t = t.slice(3);
  }
  const list = LAYOUTS[layout][layer];
  const index = list.findIndex((p) => p.toLowerCase() === t);
  return index < 0 ? null : { layer, index };
}

// ---------------------------------------------------------------------------
// Geometry, in key units. Approximates the Advantage2's two concave wells,
// function strips and thumb clusters.

const LEFT_COL_X = [0, 1.25, 2.25, 3.25, 4.25, 5.25]; // outer(1.25 wide), then 5 cols
const LEFT_COL_DY = [0.35, 0.35, 0.15, 0, 0.15, 0.3];
const RIGHT_X0 = 10.5;
const BOARD_W = 16.75;
const RIGHT_COL_X = [0, 1, 2, 3, 4, 5].map((c) => RIGHT_X0 + c); // inner col first; outer is 1.25 wide
const RIGHT_COL_DY = [0.3, 0.15, 0, 0.15, 0.35, 0.35];
const ROW_Y = [1.1, 2.1, 3.1, 4.1, 5.1];

function well(side, row, col) {
  const xs = side === 'L' ? LEFT_COL_X : RIGHT_COL_X;
  const dy = side === 'L' ? LEFT_COL_DY : RIGHT_COL_DY;
  const outer = side === 'L' ? col === 0 : col === 5;
  return { x: xs[col], y: ROW_Y[row] + dy[col], w: outer ? 1.25 : 1, h: 1 };
}

const fn = (i, x0) => ({ x: x0 + i * 0.79, y: 0, w: 0.72, h: 0.72, small: true });

/** @type {Record<number,{x:number,y:number,w:number,h:number,small?:boolean}>} */
export const GEOMETRY = {};
// Function strips: Esc F1..F8 on the left, F9..Program on the right.
for (let i = 0; i <= 8; i++) GEOMETRY[i] = fn(i, 0);
for (let i = 9; i <= 17; i++) GEOMETRY[i] = fn(i - 9, BOARD_W - (8 * 0.79 + 0.72));

const rows = [
  // [left positions (outer..inner)], [right positions (inner..outer)]
  [[18, 19, 20, 21, 22, 23], [24, 25, 26, 27, 28, 29]],
  [[30, 31, 32, 33, 34, 35], [36, 37, 38, 39, 40, 41]],
  [[42, 43, 44, 45, 46, 47], [52, 53, 54, 55, 56, 57]],
  [[58, 59, 60, 61, 62, 63], [70, 71, 72, 73, 74, 75]],
];
rows.forEach(([l, r], row) => {
  l.forEach((p, c) => (GEOMETRY[p] = well('L', row, c)));
  r.forEach((p, c) => (GEOMETRY[p] = well('R', row, c)));
});
// Bottom row: 4 keys under columns 1..4 on each side.
[76, 77, 78, 79].forEach((p, i) => (GEOMETRY[p] = well('L', 4, i + 1)));
[82, 83, 84, 85].forEach((p, i) => (GEOMETRY[p] = well('R', 4, i + 1)));

// Thumb clusters.
const TY = 6.25;
const LT = [5.15, 6.15, 7.15];
const RT = [8.6, 9.6, 10.6];
Object.assign(GEOMETRY, {
  48: { x: LT[1], y: TY, w: 1, h: 1 }, // L Ctrl
  49: { x: LT[2], y: TY, w: 1, h: 1 }, // L Alt
  64: { x: LT[0], y: TY + 1, w: 1, h: 2 }, // Backspace
  65: { x: LT[1], y: TY + 1, w: 1, h: 2 }, // Delete
  66: { x: LT[2], y: TY + 1, w: 1, h: 1 }, // Home
  80: { x: LT[2], y: TY + 2, w: 1, h: 1 }, // End
  50: { x: RT[0], y: TY, w: 1, h: 1 }, // R Win / Cmd
  51: { x: RT[1], y: TY, w: 1, h: 1 }, // R Ctrl
  67: { x: RT[0], y: TY + 1, w: 1, h: 1 }, // Page Up
  81: { x: RT[0], y: TY + 2, w: 1, h: 1 }, // Page Down
  68: { x: RT[1], y: TY + 1, w: 1, h: 2 }, // Enter
  69: { x: RT[2], y: TY + 1, w: 1, h: 2 }, // Space
  // Optional foot pedal jack
  86: { x: 6.9, y: 9.7, w: 1, h: 0.72, small: true, pedal: true },
  87: { x: 7.9, y: 9.7, w: 1, h: 0.72, small: true, pedal: true },
  88: { x: 8.9, y: 9.7, w: 1, h: 0.72, small: true, pedal: true },
});

export const BOARD_SIZE = { w: BOARD_W, h: 10.5 };
