// Checks a layout for things the Advantage2 firmware handles badly or
// surprisingly, using the rules in the Advantage2 User's Manual (sections 6
// and 7). Each finding can carry a fix that edits the LayoutDoc.

import { findKey, labelFor, LAYOUTS, NO_MACRO_POSITIONS, MODIFIER_TOKENS } from './keys.js';
import { MAX_MACRO_KEYSTROKES, countKeystrokes } from './layout-file.js';

/**
 * @typedef {{level:'error'|'warn'|'info', file:string, msg:string, pos?:{layer:string,index:number},
 *   fix?:{label:string, apply:(doc:any)=>void}}} Finding
 */

const VALID_DELAYS = new Set(['d125', 'd500']);
const WIN_KEYS = new Set(['lwin', 'rwin']);

/** Is this macro step something the firmware understands? */
export function knownStep(step) {
  if (step === ' ' || step === '') return true; // the official app's press/release split
  const t = step.replace(/^[-+](?=.)/, '').toLowerCase();
  // Plain shift/ctrl/alt/win also appear in Kinesis's own files and app.
  if (/^speed[1-9]$/.test(t) || VALID_DELAYS.has(t) || MODIFIER_TOKENS.has(t)) return true;
  return !!findKey(t);
}

/** Delay steps for a length in ms, in the 125 and 500 ms pieces the firmware allows. */
export function delaySteps(ms) {
  const n = Math.max(1, Math.round(ms / 125));
  return [...Array(Math.floor(n / 4)).fill('d500'), ...Array(n % 4).fill('d125')];
}

const where = (doc, pos, mac) =>
  `${labelFor(LAYOUTS[doc.layout][pos.layer][pos.index], mac)}${pos.layer === 'kp' ? ' (keypad layer)' : ''}`;

/**
 * Check one layout file.
 * @param {string} file @param {import('./layout-file.js').LayoutDoc} doc
 * @param {{mac?:boolean}} [opts]
 * @returns {Finding[]}
 */
export function checkLayout(file, doc, { mac = false } = {}) {
  /** @type {Finding[]} */
  const out = [];
  const add = (level, msg, pos, fix) => out.push({ level, file, msg, pos, fix });
  const W = (pos) => where(doc, pos, mac);
  const key = (pos) => `${pos.layer}/${pos.index}`;

  // Several remaps on one key: the keyboard uses the last line.
  const binds = new Map();
  for (const e of doc.entries) {
    if (e.kind === 'remap' || e.kind === 'taphold') (binds.get(key(e.pos)) || binds.set(key(e.pos), []).get(key(e.pos))).push(e);
  }
  for (const list of binds.values()) {
    if (list.length < 2) continue;
    const pos = list[0].pos;
    add('warn', `${W(pos)} is set ${list.length} times. The keyboard uses the last line, which is what the editor shows.`, pos, {
      label: 'Keep only the last one',
      apply: (d) => list.slice(0, -1).forEach((e) => d.deleteEntry(e)),
    });
  }

  for (const e of doc.entries) {
    if (e.kind === 'remap') {
      if (!findKey(e.action)) add('warn', `${W(e.pos)} is set to “${e.action}”, which isn't a key name the keyboard knows. It will probably type its normal key.`, e.pos);
      else if (/^[A-Z]$/.test(e.action)) {
        add('info', `${W(e.pos)} is set to capital “${e.action}”, but key names ignore capitals, so it types a lowercase ${e.action.toLowerCase()}. To type a capital, make it a macro.`, e.pos);
      }
    }
    if (e.kind === 'taphold') {
      if (!(e.delay >= 1 && e.delay <= 999)) add('error', `${W(e.pos)}: the tap-and-hold delay must be 1–999 ms (it is ${e.delay}).`, e.pos);
      for (const t of [e.tap, e.hold]) if (!findKey(t)) add('warn', `${W(e.pos)}: tap-and-hold uses “${t}”, which isn't a key name the keyboard knows.`, e.pos);
    }
    if (e.kind !== 'macro') continue;

    const trig = [...e.triggers.map((t) => labelFor(t, mac)), W(e.pos)].join(' + ');
    if (NO_MACRO_POSITIONS.has(e.pos.index)) {
      add('error', `The macro on ${trig}: a modifier key (Shift, Ctrl, Alt, ${mac ? 'Cmd' : 'Win'}) can't start a macro. It may work until the keyboard is unplugged, then it disappears.`, e.pos, {
        label: 'Delete this macro', apply: (d) => d.deleteEntry(e),
      });
    }
    const bad = e.steps.filter((s) => /^d\d+$/i.test(s) && !VALID_DELAYS.has(s.toLowerCase()));
    if (bad.length) {
      add('error', `The macro on ${trig} has a ${bad.map((s) => `${s.slice(1)} ms`).join(', ')} delay. Only 125 ms and 500 ms delays exist; others cause an error.`, e.pos, {
        label: 'Use 125/500 ms pieces',
        apply: (d) => d.saveMacro(e.pos.layer, e.pos.index, {
          triggers: e.triggers, speed: e.speed,
          steps: e.steps.flatMap((s) => (bad.includes(s) ? delaySteps(Number(s.slice(1))) : [s])),
        }, e),
      });
    }
    const unknown = [...new Set(e.steps.filter((s) => !knownStep(s) && !bad.includes(s)))];
    if (unknown.length) add('warn', `The macro on ${trig} uses ${unknown.map((s) => `“${s}”`).join(', ')}, which the keyboard doesn't know.`, e.pos);
    if (countKeystrokes(e.steps) > MAX_MACRO_KEYSTROKES) add('warn', `The macro on ${trig} is longer than the keyboard can store (about ${MAX_MACRO_KEYSTROKES} keystrokes). It will be cut short.`, e.pos);

    // Windows-key-only triggers often open the Start menu instead (manual 6.11, 7.10).
    if (e.triggers.length && e.triggers.every((t) => WIN_KEYS.has(t.toLowerCase())) && e.steps[0]?.toLowerCase() !== 'd500') {
      add('info', `The macro on ${trig} is started with only the ${mac ? 'Cmd' : 'Windows'} key held. ${mac ? 'If it doesn\'t play reliably' : 'If the Start menu opens instead'}, Kinesis suggests starting it with a half-second pause and Escape.`, e.pos, {
        label: 'Add the pause and Escape',
        apply: (d) => d.saveMacro(e.pos.layer, e.pos.index, { triggers: e.triggers, speed: e.speed, steps: ['d500', 'escape', ...e.steps] }, e),
      });
    }
    if (!e.triggers.length) {
      const b = (binds.get(key(e.pos)) || []).at(-1);
      if (b) add('info', `${W(e.pos)} has both a ${b.kind === 'taphold' ? 'tap-and-hold setting' : 'remap'} and a macro. The macro plays and the ${b.kind === 'taphold' ? 'tap-and-hold' : 'remap'} is ignored (unless macros are turned off).`, e.pos);
    }
  }

  for (const e of doc.disabledEntries()) {
    add('info', `Turned off with “*”: ${e.raw.trim()}`, e.inner?.pos || undefined, {
      label: 'Turn it back on', apply: (d) => d.setEnabled(e, true),
    });
  }
  return out;
}

/**
 * Check every layout plus settings that affect them.
 * @param {Record<string, import('./layout-file.js').LayoutDoc>} docs
 * @param {import('./state-file.js').StateDoc|null} state
 * @param {{firmware?:string}|null} version
 */
export function checkAll(docs, state, version, opts = {}) {
  const out = [];
  for (const [file, doc] of Object.entries(docs)) out.push(...checkLayout(file, doc, opts));
  const macros = Object.values(docs).some((d) => d.entries.some((e) => e.kind === 'macro'));
  if (state && macros) {
    if (state.get('macro_speed') === '0') {
      out.push({ level: 'warn', file: 'state.txt', msg: 'Macro playback speed is 0, which turns all macros off. Set it to 1–9 in Keyboard settings.' });
    }
    if ((state.get('macro_disable') || '').toLowerCase() === 'on') {
      out.push({ level: 'warn', file: 'state.txt', msg: 'Macros are turned off on the keyboard (macro_disable=ON). Choosing a macro speed with Progrm + F10 then 1–9 turns them back on.' });
    }
  }
  if (/2mb/i.test(version?.firmware || '')) {
    out.push({ level: 'info', file: 'version.txt', msg: 'This keyboard has the older 2MB v-Drive. Kinesis advises “conditioning” layout files on the keyboard before editing them on a computer: with the v-Drive off, press Progrm + F5 then Progrm + F7 (your usual thumb mode). See Troubleshooting.' });
  }
  return out;
}

