// Reads and writes Advantage2 layout files (qwerty.txt / dvorak.txt).
//
// Syntax (from the Advantage2 firmware and the official SmartSet app):
//   [caps]>[lctrl]                      remap: position > action
//   *[caps]>[lctrl]                     "*" in front turns a line off
//   [kp-a]>[b]                          same, on the keypad layer
//   [caps]>[escape][t&h250][lctrl]      tap and hold: tap, delay (ms), hold
//   {lctrl}{d}>{speed5}{h}{i}           macro: co-triggers + trigger > keystrokes
//   {-lshift}{a}{+lshift}               "-" = press and hold, "+" = release
//
// Design rule: a line we did not change is written back byte-for-byte, and a
// line we cannot read is kept as it is. Saving never silently drops anything.

import { resolvePosition, positionToken, KEYPAD_EXCEPTIONS } from './keys.js';

const REMAP_RE = /^\[([^\]]+)\]>((?:\[[^\]]*\])+)\s*$/;
const MACRO_RE = /^((?:\{[^}]*\})+)>((?:\{[^}]*\})*)\s*$/;
const BRACKETS = /\[([^\]]*)\]/g;
const BRACES = /\{([^}]*)\}/g;

export const TAP_HOLD_PREFIX = 't&h';
export const DEFAULT_TAP_HOLD_DELAY = 250;
export const MAX_MACROS_PER_KEY = 3;
export const MAX_MACRO_KEYSTROKES = 300;

const all = (re, s) => [...s.matchAll(re)].map((m) => m[1]);

/**
 * @typedef {{layer:'top'|'kp', index:number}} Pos
 * @typedef {{id:number, raw:string|null, kind:'remap'|'taphold'|'macro'|'other',
 *   pos?:Pos|null, action?:string, tap?:string, hold?:string, delay?:number,
 *   triggers?:string[], speed?:number|null, steps?:string[], unknownPos?:string}} Entry
 */

let nextId = 1;

/** Parse one line into an entry. Never throws. */
export function parseLine(raw, layout) {
  const line = raw.trim();
  const id = nextId++;
  if (!line) return { id, raw, kind: 'other' };
  // "*" in front of a line turns it off (manual section 7.10, "Commenting Out").
  if (line.startsWith('*')) return { id, raw, kind: 'other', disabled: true, inner: parseLine(line.replace(/^\*+/, ''), layout), problem: null };

  let m = REMAP_RE.exec(line);
  if (m) {
    const pos = resolvePosition(layout, m[1]);
    const rhs = all(BRACKETS, m[2]);
    if (pos && rhs.length === 1 && rhs[0] !== '') {
      return { id, raw, kind: 'remap', pos, action: rhs[0] };
    }
    if (pos && rhs.length === 3 && rhs[1].toLowerCase().startsWith(TAP_HOLD_PREFIX)) {
      const delay = parseInt(rhs[1].slice(TAP_HOLD_PREFIX.length), 10);
      return {
        id, raw, kind: 'taphold', pos, tap: rhs[0], hold: rhs[2],
        delay: Number.isFinite(delay) ? delay : DEFAULT_TAP_HOLD_DELAY,
      };
    }
    return { id, raw, kind: 'other', problem: pos ? 'Unrecognised action' : `Unknown key position “${m[1]}”` };
  }

  m = MACRO_RE.exec(line);
  if (m) {
    const lhs = all(BRACES, m[1]);
    const trigger = lhs[lhs.length - 1];
    const pos = resolvePosition(layout, trigger);
    if (!pos) return { id, raw, kind: 'other', problem: `Unknown macro trigger “${trigger}”` };
    const triggers = lhs.slice(0, -1).map(stripKp);
    let steps = all(BRACES, m[2]);
    let speed = null;
    const sm = steps.length ? /^speed(\d)$/i.exec(steps[0]) : null;
    if (sm) {
      speed = Number(sm[1]);
      steps = steps.slice(1);
    }
    return { id, raw, kind: 'macro', pos, triggers, speed, steps };
  }

  return { id, raw, kind: 'other', problem: line.includes('>') ? 'Line not understood' : null };
}

function stripKp(t) {
  return t.toLowerCase().startsWith('kp-') ? t.slice(3) : t;
}

/** Serialise an entry to a line in the same format the official app writes. */
export function formatEntry(e, layout) {
  if (e.raw != null && !e.dirty) return e.raw;
  const pt = positionToken(layout, e.pos.layer, e.pos.index);
  switch (e.kind) {
    case 'remap':
      return `[${pt}]>[${e.action}]`;
    case 'taphold':
      return `[${pt}]>[${e.tap}][${TAP_HOLD_PREFIX}${e.delay}][${e.hold}]`;
    case 'macro': {
      // Co-triggers take the same layer prefix as the trigger key.
      const pre = e.pos.layer === 'kp' ? 'kp-' : '';
      const co = e.triggers.map((t) => `{${KEYPAD_EXCEPTIONS.has(t) ? t : pre + t}}`).join('');
      const speed = e.speed >= 1 && e.speed <= 9 ? `{speed${e.speed}}` : '';
      return `${co}{${pt}}>${speed}${e.steps.map((s) => `{${s}}`).join('')}`;
    }
    default:
      return e.raw ?? '';
  }
}

const samePos = (a, b) => a && b && a.layer === b.layer && a.index === b.index;
const sameTriggers = (a, b) => [...a].map((t) => t.toLowerCase()).sort().join() === [...b].map((t) => t.toLowerCase()).sort().join();

/** An editable layout file. */
export class LayoutDoc {
  /** @param {string} text @param {'qwerty'|'dvorak'} layout */
  constructor(text, layout) {
    this.layout = layout;
    this.eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/);
    this.finalNewline = lines.length > 1 && lines[lines.length - 1] === '';
    if (this.finalNewline) lines.pop();
    if (lines.length === 1 && lines[0] === '') lines.pop();
    /** @type {Entry[]} */
    this.entries = lines.map((l) => parseLine(l, layout));
    this.changed = false;
  }

  /** Everything assigned to one physical key on one layer. */
  keyState(layer, index) {
    const pos = { layer, index };
    const mine = this.entries.filter((e) => samePos(e.pos, pos));
    const binds = mine.filter((e) => e.kind === 'remap' || e.kind === 'taphold');
    return {
      // When a file has several bindings for one key, the last one is shown.
      binding: binds[binds.length - 1] || null,
      duplicates: binds.length > 1,
      macros: mine.filter((e) => e.kind === 'macro'),
    };
  }

  unreadable() {
    return this.entries.filter((e) => e.kind === 'other' && e.problem);
  }

  #replaceBinding(pos, fresh) {
    const idx = [];
    this.entries.forEach((e, i) => {
      if (samePos(e.pos, pos) && (e.kind === 'remap' || e.kind === 'taphold')) idx.push(i);
    });
    if (fresh) {
      fresh.id = nextId++;
      fresh.dirty = true;
      fresh.raw = null;
      fresh.pos = pos;
      if (idx.length) this.entries[idx.shift()] = fresh; // keep its place in the file
      else this.entries.push(fresh);
    }
    for (const i of idx.reverse()) this.entries.splice(i, 1);
    this.changed = true;
  }

  setRemap(layer, index, action) {
    this.#replaceBinding({ layer, index }, { kind: 'remap', action });
  }

  setTapHold(layer, index, tap, delay, hold) {
    this.#replaceBinding({ layer, index }, { kind: 'taphold', tap, delay, hold });
  }

  clearBinding(layer, index) {
    this.#replaceBinding({ layer, index }, null);
  }

  /** Add or replace a macro. Returns an error string, or null on success. */
  saveMacro(layer, index, { triggers, speed, steps }, existing = null) {
    const pos = { layer, index };
    const clash = this.entries.find(
      (e) => e !== existing && e.kind === 'macro' && samePos(e.pos, pos) && sameTriggers(e.triggers, triggers),
    );
    if (clash) return 'This key already has a macro with the same co-trigger keys.';
    const count = this.entries.filter((e) => e !== existing && e.kind === 'macro' && samePos(e.pos, pos)).length;
    if (!existing && count >= MAX_MACROS_PER_KEY) return `A key can have at most ${MAX_MACROS_PER_KEY} macros.`;
    if (!steps.length) return 'The macro is empty.';
    const fresh = { id: nextId++, kind: 'macro', pos, triggers: [...triggers], speed, steps: [...steps], raw: null, dirty: true };
    const i = existing ? this.entries.indexOf(existing) : -1;
    if (i >= 0) this.entries[i] = fresh;
    else this.entries.push(fresh);
    this.changed = true;
    return null;
  }

  /** Lines turned off with a leading "*". */
  disabledEntries() {
    return this.entries.filter((e) => e.disabled);
  }

  /** Turn a "*" line back on, or turn an entry off by adding "*". */
  setEnabled(entry, on) {
    const i = this.entries.indexOf(entry);
    if (i < 0) return;
    const text = on ? entry.raw.trim().replace(/^\*+/, '') : `*${formatEntry(entry, this.layout)}`;
    const fresh = parseLine(text, this.layout);
    fresh.raw = text;
    this.entries[i] = fresh;
    this.changed = true;
  }

  deleteEntry(entry) {
    const i = this.entries.indexOf(entry);
    if (i >= 0) {
      this.entries.splice(i, 1);
      this.changed = true;
    }
  }

  /** Remove every remap, tap-and-hold and macro, keeping unreadable lines. */
  resetAll() {
    this.entries = this.entries.filter((e) => e.kind === 'other' && e.raw.trim());
    this.changed = true;
  }

  toText() {
    const lines = this.entries.map((e) => formatEntry(e, this.layout));
    let out = lines.join(this.eol);
    if (this.finalNewline || (this.changed && lines.length)) out += this.eol;
    return out;
  }
}

// ---------------------------------------------------------------------------
// Macro helpers

/** Count keystrokes the way the official app limits them (approx. 300). */
export function countKeystrokes(steps) {
  return steps.filter((s) => s.trim() !== '').length;
}

/**
 * Turn typed text into macro steps, e.g. "Hi!" -> {-lshift}{h}{+lshift}{i}{-lshift}{1}{+lshift}.
 * Returns {steps, skipped} where skipped lists characters with no key.
 */
export function textToSteps(text, shiftMap) {
  const steps = [];
  const skipped = [];
  for (const ch of text) {
    if (ch === '\n') steps.push('enter');
    else if (ch === '\t') steps.push('tab');
    else if (ch === ' ') steps.push('space');
    else if (/[a-z0-9]/.test(ch)) steps.push(ch);
    else if (/[A-Z]/.test(ch)) steps.push('-lshift', ch.toLowerCase(), '+lshift');
    else if (shiftMap.plain.has(ch)) steps.push(shiftMap.plain.get(ch));
    else if (shiftMap.shifted.has(ch)) steps.push('-lshift', shiftMap.shifted.get(ch), '+lshift');
    else skipped.push(ch);
  }
  // Merge "+lshift -lshift" pairs so "AB" becomes {-lshift}{a}{b}{+lshift}.
  for (let i = steps.length - 2; i > 0; i--) {
    if (steps[i] === '+lshift' && steps[i + 1] === '-lshift') steps.splice(i, 2);
  }
  return { steps, skipped };
}
