import {
  KEYS, findKey, labelFor, LAYOUTS, GEOMETRY, BOARD_SIZE, LOCKED_POSITIONS, NO_MACRO_POSITIONS,
  positionToken, MODIFIER_TOKENS, THUMB_MODE_POSITIONS,
} from './keys.js';
import {
  LayoutDoc, DEFAULT_TAP_HOLD_DELAY, MAX_MACROS_PER_KEY, MAX_MACRO_KEYSTROKES, countKeystrokes, textToSteps,
} from './layout-file.js';
import { StateDoc, SETTINGS, parseVersion } from './state-file.js';
import {
  canWriteDirectly, openDrive, openFiles, openDemo, download, LAYOUT_FILES, rememberedDrive, forgetDrive, reopenDrive, drivePermission,
  hotkeyOf, layoutNames, Source,
} from './drive.js';
import { PRESETS, applyPreset, presetsFor } from './presets.js';
import { checkAll } from './checks.js';
import {
  SHORTCUTS, TROUBLES, parseStatusReport, normaliseThumbMode, THUMB_MODES, detectOS, OS_NAMES, osAdvice,
} from './guide.js';
import { listBackups, addBackup, deleteBackup } from './backups.js';
import { ICONS, TOKEN_ICONS, iconSvg } from './icons.js';
import { STRIP_POSITIONS, DEFAULT_STRIP, PAGES, pageSvg, stripSize } from './label-strip.js';
import {
  checkFirmware, featuresNeedingUpdate, checkFirmwareFile, FIRMWARE_PAGE, LATEST_CHECKED, FEATURE_MIN, compareVersions,
} from './firmware.js';

// Key combinations in help text ("Progrm + Shift + Esc") are shown in bold.
const COMBO_RE = /\b(?:Progrm|Keypad)(?: \+ (?:Shift|Esc|Print Scrn|F\d{1,2}|[A-Z0-9](?![\w–])|the hotkey|a key|that key))+/g;
function rich(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(COMBO_RE)) {
    out.push(text.slice(last, m.index), h('b', { class: 'combo' }, m[0]));
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

// ---------------------------------------------------------------------------
// Tiny DOM helper

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// State

const OS = detectOS();
const isMacPlatform = OS === 'mac';

const S = {
  source: null,
  /** @type {Record<string, LayoutDoc>} */
  docs: {},
  originals: {}, // name -> text as loaded, for revert and backup
  state: null, // StateDoc
  version: null,
  file: 'qwerty.txt',
  layoutNames: [...LAYOUT_FILES], // qwerty, dvorak, then any hotkey layouts
  layer: 'top',
  sel: null, // selected position index
  tab: 'remap',
  mac: isMacPlatform,
  macroDraft: null, // {entry, triggers, speed, steps}
};

const layoutOf = (name) => (hotkeyOf(name)?.family || (name.startsWith('dvorak') ? 'dvorak' : 'qwerty'));
/** "QWERTY", "Dvorak" or "Hotkey Q (QWERTY)" */
function fileLabel(name) {
  const hk = hotkeyOf(name);
  if (!hk) return name === 'dvorak.txt' ? 'Dvorak' : 'QWERTY';
  return `Hotkey ${hk.key.toUpperCase()} (${hk.family === 'dvorak' ? 'Dvorak' : 'QWERTY'})`;
}
const isLayoutFile = (name) => LAYOUT_FILES.includes(name) || !!hotkeyOf(name);
const doc = () => S.docs[S.file];
const L = (t) => labelFor(t, S.mac);

function toast(msg, kind = 'info', ms = 4000) {
  const t = $('toast');
  t.textContent = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = 'toast'), ms);
}

// ---------------------------------------------------------------------------
// Browser key -> firmware token (KeyboardEvent.code)

const CODE_TO_TOKEN = {
  Equal: '=', Minus: 'hyphen', Slash: '/', Backslash: '\\', Quote: "'", Backquote: '`', Semicolon: ';',
  Comma: ',', Period: '.', BracketLeft: 'obrack', BracketRight: 'cbrack', IntlBackslash: 'intl-\\',
  Escape: 'escape', PrintScreen: 'prtscr', ScrollLock: 'scroll', Pause: 'pause',
  Space: 'space', Insert: 'insert', Delete: 'delete', Backspace: 'bspace', Enter: 'enter', Tab: 'tab', CapsLock: 'caps',
  Home: 'home', End: 'end', PageUp: 'pup', PageDown: 'pdown',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  ShiftLeft: 'lshift', ShiftRight: 'rshift', ControlLeft: 'lctrl', ControlRight: 'rctrl',
  AltLeft: 'lalt', AltRight: 'ralt', MetaLeft: 'lwin', MetaRight: 'rwin', OSLeft: 'lwin', OSRight: 'rwin',
  NumLock: 'numlk', NumpadDivide: 'kpdiv', NumpadMultiply: 'kpmult', NumpadSubtract: 'kpmin', NumpadAdd: 'kpplus',
  NumpadDecimal: 'kp.', NumpadEnter: 'kpenter', NumpadEqual: 'kp=', ContextMenu: 'menu',
  AudioVolumeMute: 'mute', AudioVolumeDown: 'vol-', AudioVolumeUp: 'vol+',
  MediaPlayPause: 'play', MediaTrackPrevious: 'prev', MediaTrackNext: 'next',
};
function tokenFromEvent(e) {
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^Numpad\d$/.test(c)) return 'kp' + c.slice(6);
  if (/^F\d{1,2}$/.test(c)) return c;
  return CODE_TO_TOKEN[c] || null;
}

const SHIFT_MAP = {
  plain: new Map(KEYS.filter((k) => k.shift).map((k) => [k.l, k.t])),
  shifted: new Map(KEYS.filter((k) => k.shift).map((k) => [k.shift, k.t])),
};

// ---------------------------------------------------------------------------
// Loading

async function load(getSource) {
  $('connect-error').textContent = '';
  let src;
  try {
    src = await getSource();
  } catch (err) {
    if (err?.name === 'AbortError') return;
    $('connect-error').textContent = err?.message || String(err);
    return;
  }
  stopWatchingDrive();
  $('drive-status').textContent = '';
  S.source = src;
  S.docs = {};
  S.originals = {};
  for (const [name, text] of src.files) S.originals[name] = text;
  S.layoutNames = layoutNames(src.files);
  for (const name of S.layoutNames) {
    // A missing layout file starts empty; it is only written if you change it.
    S.docs[name] = new LayoutDoc(src.files.get(name) ?? '', layoutOf(name));
  }
  S.state = src.files.has('state.txt') ? new StateDoc(src.files.get('state.txt')) : null;
  S.version = parseVersion(src.files.get('version.txt') || '');
  const startup = S.state?.get('startup_file')?.toLowerCase();
  S.file = S.layoutNames.find((n) => n.toLowerCase() === startup) || 'qwerty.txt';
  // Keep a copy of what was on the keyboard, in this browser.
  if (src.kind === 'drive') addBackup({ ...S.originals }, { reason: 'Opened from the keyboard', source: src.name });
  S.afterSave = false;
  S.layer = 'top';
  S.sel = null;
  $('connect').hidden = true;
  $('editor').hidden = false;
  $('toolbar').hidden = false;
  renderAll();
  if (src.kind === 'drive') toast(`Loaded from ${src.name}`, 'ok');
}

function anyChanges() {
  return Object.values(S.docs).some((d) => d.changed) || !!S.state?.changed;
}

// ---------------------------------------------------------------------------
// Toolbar

function renderToolbar() {
  const tb = $('toolbar');
  const seg = (items, value, onPick, label) =>
    h('div', { class: 'seg', role: 'group', 'aria-label': label },
      items.map(([v, text]) =>
        h('button', { class: v === value ? 'on' : '', 'aria-pressed': String(v === value), onclick: () => onPick(v) }, text)));

  const dirty = anyChanges();
  const src = S.source;
  const saveLabel = src.writable ? 'Save to keyboard' : 'Download changed files';
  tb.replaceChildren(...[
    seg([['qwerty.txt', 'QWERTY'], ['dvorak.txt', 'Dvorak']], S.file, (v) => { S.file = v; S.sel = null; renderAll(); }, 'Layout file'),
    hotkeySelect(),
    seg([['top', 'Top layer'], ['kp', 'Keypad layer']], S.layer, (v) => { S.layer = v; renderAll(); }, 'Layer'),
    seg([[false, 'Windows'], [true, 'Mac']], S.mac, (v) => { S.mac = v; renderAll(); }, 'Key names'),
    h('span', { class: 'spacer' }),
    h('span', { class: `src ${src.kind}` }, src.kind === 'drive' ? `● ${src.name}` : src.kind === 'demo' ? 'Demo' : 'Opened files'),
    h('button', { onclick: backup, title: 'Download the files as they were when loaded' }, 'Backup'),
    h('button', { onclick: revert, disabled: !dirty }, 'Revert'),
    h('button', { class: 'primary', onclick: save, disabled: !dirty }, dirty ? saveLabel : 'No changes'),
  ].filter(Boolean));
}

/** A menu of hotkey layouts (q_qwerty.txt…), when the keyboard has any. */
function hotkeySelect() {
  const hot = S.layoutNames.filter(hotkeyOf);
  if (!hot.length) return null;
  return h('select', {
    class: `hotkey-select${hotkeyOf(S.file) ? ' on' : ''}`,
    'aria-label': 'Hotkey layout',
    onchange: (e) => { if (e.target.value) { S.file = e.target.value; S.sel = null; renderAll(); } },
  },
  h('option', { value: '', selected: !hotkeyOf(S.file) }, `Hotkey layouts (${hot.length})…`),
  hot.map((n) => h('option', { value: n, selected: n === S.file }, `${fileLabel(n)}${S.docs[n].changed ? ' •' : ''}`)));
}

function backup() {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const names = Object.keys(S.originals);
  if (!names.length) return toast('Nothing to back up.');
  for (const n of names) download(`adv2-backup-${stamp}-${n}`, S.originals[n]);
  toast(`Downloaded ${names.length} backup file(s).`, 'ok');
}

function revert() {
  if (!confirm('Discard all unsaved changes?')) return;
  for (const name of S.layoutNames) S.docs[name] = new LayoutDoc(S.originals[name] ?? '', layoutOf(name));
  S.state = S.originals['state.txt'] != null ? new StateDoc(S.originals['state.txt']) : null;
  S.macroDraft = null;
  renderAll();
}

async function save() {
  const out = [];
  for (const name of S.layoutNames) if (S.docs[name].changed) out.push([name, S.docs[name].toText()]);
  if (S.state?.changed) out.push(['state.txt', S.state.toText()]);
  if (!out.length) return;

  const src = S.source;
  if (!src.writable) {
    for (const [n, t] of out) download(n, t);
    toast(`Downloaded ${out.map((o) => o[0]).join(', ')}. Copy them into the “active” folder on the keyboard's drive.`, 'ok', 9000);
    markSaved(out);
    return;
  }
  // Keep a copy of what was on the drive in this browser, in case it's needed.
  try {
    addBackup({ ...S.originals }, { reason: 'Before saving', source: src.name });
  } catch { /* storage disabled: the Backup button still works */ }
  try {
    for (const [n, t] of out) await src.write(n, t);
  } catch (err) {
    toast(`Couldn't save: ${err.message}. Is the v-Drive still open?`, 'error', 10000);
    return;
  }
  markSaved(out);
  S.afterSave = out.map(([n]) => n);
  renderAfterSave();
  toast('Saved to the keyboard.', 'ok');
}

/** What to do after saving: the keyboard reads its files only when told to. */
function renderAfterSave() {
  const box = $('after-save');
  if (!S.afterSave || anyChanges()) { box.hidden = true; return; }
  const layouts = S.afterSave.filter(isLayoutFile);
  const reload = layouts.map((n) => {
    const hk = hotkeyOf(n);
    return hk ? `Progrm + ${hk.key.toUpperCase()}` : n === 'dvorak.txt' ? 'Progrm + F4' : 'Progrm + F3';
  });
  box.hidden = false;
  box.replaceChildren(
    h('b', {}, `Saved ${S.afterSave.join(', ')}. The keyboard uses the changes once it rereads its files:`),
    h('ol', {},
      h('li', {}, rich(`Eject the ${S.source.name} drive in ${OS === 'mac' ? 'Finder' : OS === 'windows' ? 'File Explorer (right-click, Eject)' : 'your file manager'}, then press Progrm + F1 to turn the v-Drive off.`)),
      reload.length ? h('li', {}, 'Or, to keep the drive open: ', rich(`press ${[...new Set(reload)].join(' or ')} to reload the layout now.`)) : null,
      S.afterSave.includes('state.txt') ? h('li', {}, 'Settings changes are read when the v-Drive turns off or the keyboard is plugged in again.') : null),
    h('div', { class: 'row' },
      h('button', { class: 'small-btn', onclick: () => { S.tester = true; renderTester(); } }, 'Test the keys'),
      h('button', { class: 'small-btn', onclick: () => { S.afterSave = false; renderAfterSave(); } }, 'Done')));
}

function markSaved(out) {
  for (const [n, t] of out) {
    S.originals[n] = t;
    if (n === 'state.txt') S.state = new StateDoc(t);
    else S.docs[n] = new LayoutDoc(t, layoutOf(n));
  }
  renderAll();
}

window.addEventListener('beforeunload', (e) => {
  if (S.source && anyChanges()) e.preventDefault();
});

// ---------------------------------------------------------------------------
// Keyboard

function renderBoard() {
  const board = $('board');
  board.style.aspectRatio = `${BOARD_SIZE.w} / ${BOARD_SIZE.h}`;
  const d = doc();
  const layout = layoutOf(S.file);
  const keys = [];
  const flagged = new Set((S.findings || [])
    .filter((f) => f.file === S.file && f.pos?.layer === S.layer && f.level !== 'info').map((f) => f.pos.index));
  $('legend-flag').hidden = !flagged.size;
  for (let i = 0; i < 89; i++) {
    const g = GEOMETRY[i];
    const def = LAYOUTS[layout][S.layer][i];
    const st = d.keyState(S.layer, i);
    const b = st.binding;
    const locked = LOCKED_POSITIONS.has(i);
    let main = L(def);
    let sub = '';
    const cls = ['key'];
    if (g.small) cls.push('small');
    if (g.pedal) cls.push('pedal');
    if (locked) cls.push('locked');
    if (S.layer === 'kp' && def !== LAYOUTS[layout].top[i]) cls.push('kpkey');
    if (b?.kind === 'remap') {
      cls.push('remap');
      main = L(b.action);
      sub = L(def);
    } else if (b?.kind === 'taphold') {
      cls.push('taphold');
      main = `${L(b.tap)} / ${L(b.hold)}`;
      sub = L(def);
    }
    if (st.macros.length) cls.push('macro');
    if (S.showThumb && THUMB_MODE_POSITIONS[S.layer].has(i)) cls.push('thumbmode');
    if (flagged.has(i)) cls.push('flag');
    const shifted = shiftedChar(st);
    if (shifted) {
      main = shifted;
      sub = L(def);
      if (!cls.includes('remap')) cls.push('remap');
    }
    const named = presetName(i, st);
    if (named) {
      main = named;
      sub = L(def);
      if (!cls.includes('remap')) cls.push('remap');
    }
    if (S.sel === i) cls.push('sel');
    const title = [
      `${L(def)}${S.layer === 'kp' ? ' (keypad layer)' : ''}`,
      b?.kind === 'remap' ? `→ ${L(b.action)}` : '',
      b?.kind === 'taphold' ? `tap: ${L(b.tap)}, hold: ${L(b.hold)} (${b.delay} ms)` : '',
      st.macros.length ? `${st.macros.length} macro(s)` : '',
    ].filter(Boolean).join('\n');
    keys.push({
      i,
      g,
      el: h('button', {
        class: cls.join(' '),
        'data-i': i,
        title,
        'aria-label': title.replace(/\n/g, ', '),
        disabled: locked,
        onclick: () => select(i),
      },
      h('span', { class: 'main' }, main),
      sub ? h('span', { class: 'sub' }, sub) : null,
      st.macros.length ? h('span', { class: 'badge' }, `M${st.macros.length > 1 ? st.macros.length : ''}`) : null,
      ),
    });
  }

  // The label strip under each half's function keys, like the printed one.
  const stripSlots = Object.values(STRIP_POSITIONS).flat().map((i) => [i, stripSlot(i)]);
  if (stripSlots.some(([, s]) => s)) {
    for (const side of Object.values(STRIP_POSITIONS)) {
      const a = GEOMETRY[side[0]];
      const b = GEOMETRY[side[side.length - 1]];
      keys.push({ i: -1, g: { x: a.x - 0.04, y: 0.77, w: b.x + b.w - a.x + 0.08, h: 0.28 }, el: h('div', { class: 'fn-strip' }) });
    }
    for (const [i, s] of stripSlots) {
      if (!s) continue;
      const g = GEOMETRY[i];
      const label = s.icon ? ICONS[s.icon].label : s.text;
      keys.push({
        i: -1,
        g: { x: g.x + 0.1, y: 0.79, w: g.w - 0.2, h: 0.24 },
        el: h('button', { class: 'fn-icon', title: `Label strip: ${label}`, 'aria-label': `Label strip: ${label}`, onclick: () => select(i) },
          s.icon ? iconEl(s.icon) : h('span', { class: 'fn-text' }, s.text)),
      });
    }
  }

  // Position each key as a percentage of the area it is drawn in.
  const place = (el, g, x0, W, H) => Object.assign(el.style, {
    left: `${((g.x - x0) / W) * 100}%`, top: `${(g.y / H) * 100}%`,
    width: `${(g.w / W) * 100}%`, height: `${(g.h / H) * 100}%`,
  });
  const pedalLabel = (x, y, W, H) =>
    h('div', { class: 'pedal-label', style: { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` } }, 'Foot pedal (optional)');

  S.split = isNarrow();
  if (!S.split) {
    board.className = 'board';
    board.style.aspectRatio = `${BOARD_SIZE.w} / ${BOARD_SIZE.h}`;
    for (const k of keys) place(k.el, k.g, 0, BOARD_SIZE.w, BOARD_SIZE.h);
    board.replaceChildren(...keys.map((k) => k.el), pedalLabel(6.9, 9.2, BOARD_SIZE.w, BOARD_SIZE.h));
    return;
  }

  // Narrow screens: draw the two halves one above the other, each full width.
  const HALF = BOARD_SIZE.w / 2;
  const H = 9.4;
  const mk = () => h('div', { class: 'board-half', style: { aspectRatio: `${HALF} / ${H}` } });
  const left = mk();
  const right = mk();
  for (const k of keys) {
    if (k.g.pedal) {
      // Pedals go in the empty space at the bottom left of the left half.
      place(k.el, { ...k.g, x: 0.3 + (k.i - 86) * 1.15, y: 7.75, w: 1.05 }, 0, HALF, H);
      left.append(k.el);
    } else if (k.g.x + k.g.w / 2 < HALF) {
      place(k.el, k.g, 0, HALF, H);
      left.append(k.el);
    } else {
      place(k.el, k.g, HALF, HALF, H);
      right.append(k.el);
    }
  }
  left.append(pedalLabel(0.3, 7.25, HALF, H));
  board.className = 'board split';
  board.style.aspectRatio = '';
  board.replaceChildren(h('div', { class: 'half-name' }, 'Left half'), left, h('div', { class: 'half-name' }, 'Right half'), right);
}

const isNarrow = () => ($('board').parentElement.clientWidth || innerWidth) < 640;

// Switch between the whole-keyboard and split views when the window is resized.
new ResizeObserver(() => {
  if (S.source && !$('editor').hidden && isNarrow() !== S.split) renderBoard();
}).observe(document.querySelector('.board-wrap'));

/** If a key is set exactly as a preset sets it, the preset's name for it (e.g. "Spotlight search"). */
const platform = () => (S.mac ? 'mac' : 'windows');
// The Win/Mac switch's own presets first, so its labels win where both match.
const presetsInOrder = () => [...PRESETS].sort((x, y) => (y.platform === platform()) - (x.platform === platform()));

function presetName(i, st, only = null) {
  for (const p of only ? [only] : presetsInOrder()) {
    if (p.layer !== (only ? only.layer : S.layer)) continue;
    const k = p.keys.find((x) => x.pos === i);
    if (!k) continue;
    if (k.remap && st.binding?.kind === 'remap' && st.binding.action.toLowerCase() === k.remap.toLowerCase()) return k.short || k.label;
    if (k.macro && st.macros.some((m) => !m.triggers.length && m.steps.join() === k.macro.join())) return k.short || k.label;
  }
  return null;
}

/**
 * The label-strip icon for a key, from what it does on the top layer: the
 * preset that set it, or an obvious remap target (mute, volume…).
 */
function iconFor(i, d = doc()) {
  const st = d.keyState('top', i);
  for (const p of presetsInOrder()) {
    if (p.layer !== 'top') continue;
    const k = p.keys.find((x) => x.pos === i);
    if (!k?.icon) continue;
    if (k.remap && st.binding?.kind === 'remap' && st.binding.action.toLowerCase() === k.remap.toLowerCase()) return k.icon;
    if (k.macro && st.macros.some((m) => !m.triggers.length && m.steps.join() === k.macro.join())) return k.icon;
  }
  if (st.binding?.kind === 'remap') return TOKEN_ICONS[st.binding.action.toLowerCase()] || null;
  return null;
}

/** An inline SVG icon element. */
function iconEl(id, cls = 'icon') {
  const span = h('span', { class: cls, 'aria-hidden': 'true' });
  span.innerHTML = iconSvg(id, 'width="100%" height="100%"');
  return span;
}

/** What a strip slot shows: the user's choice for that key, else the automatic icon. */
function stripSlot(i) {
  const o = S.strip.overrides[i];
  if (o?.none) return null;
  if (o?.text) return { text: o.text };
  if (o?.icon) return { icon: o.icon };
  const auto = iconFor(i);
  return auto ? { icon: auto } : null;
}

function presetCard(p, d) {
  const fileName = fileLabel(S.file);
  const layout = layoutOf(S.file);
  const applied = p.keys.every((k) => presetName(k.pos, d.keyState(p.layer, k.pos), p) != null);
  return h('div', { class: 'preset' },
    h('b', {}, p.title),
    h('p', { class: 'muted small' }, p.description),
    h('details', {}, h('summary', {}, 'What each key will do'),
      h('table', { class: 'preset-table' }, h('tbody', {},
        p.keys.map((k) => h('tr', {},
          h('td', {}, L(LAYOUTS[layout][p.layer][k.pos])),
          h('td', {}, k.label, k.shortcut ? h('span', { class: 'muted small' }, ` ${k.shortcut}`) : null,
            k.note ? h('div', { class: 'muted small' }, k.note) : null)))))),
    h('button', {
      class: 'primary',
      onclick: () => {
        if (!confirm(`Apply “${p.title}” to the ${fileName} file? It replaces whatever these ${p.keys.length} keys do now. You can still Revert before saving.`)) return;
        const problems = applyPreset(d, p);
        if (S.layer !== p.layer) S.layer = p.layer;
        renderAll();
        if (problems.length) toast(`Applied, except: ${problems.join('; ')}`, 'error', 10000);
        else toast(`“${p.title}” applied to ${fileName}. Click Save to put it on the keyboard.`, 'ok', 7000);
      },
    }, applied ? `Re-apply to ${fileName}` : `Apply to ${fileName}`),
  );
}

function openBox(e, id) {
  e?.preventDefault();
  const b = $(id);
  b.open = true;
  b.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function deleteHotkeyLayout() {
  const name = S.file;
  if (!confirm(`Delete ${name} from the keyboard? Progrm + ${hotkeyOf(name).key.toUpperCase()} will no longer load it. A copy stays in this browser's Backups.`)) return;
  try {
    addBackup({ [name]: S.originals[name] ?? S.docs[name].toText() }, { reason: `Before deleting ${name}`, source: S.source.name });
    await S.source.remove(name);
  } catch (err) {
    return toast(`Couldn't delete ${name}: ${err.message}`, 'error', 10000);
  }
  delete S.docs[name];
  delete S.originals[name];
  S.layoutNames = S.layoutNames.filter((n) => n !== name);
  S.file = 'qwerty.txt';
  renderAll();
  toast(`Deleted ${name}.`, 'ok');
}

// ---------------------------------------------------------------------------
// Setting the keyboard up for this computer (manual 5.3, 5.6)

const SETUP_KEY = 'adv2-setup-dismissed';

/** The thumb key mode in state.txt, if loaded. */
const currentThumbMode = () => normaliseThumbMode(S.state?.get('thumb_mode')) || S.report?.thumbMode || null;

function setupAdvice() {
  const a = osAdvice(OS);
  const mode = currentThumbMode();
  const preset = a.preset && PRESETS.find((p) => p.id === a.preset);
  const presetDone = preset && S.source && preset.keys.every((k) => presetName(k.pos, doc().keyState(preset.layer, k.pos), preset) != null);
  return { a, mode, preset, presetDone, modeOk: mode ? mode === a.mode : null, namesOk: S.mac === a.mac };
}

/** A short card at the top of the panel, until the setup matches this computer or it is dismissed. */
function setupCard() {
  if (OS === 'other' || localStorage.getItem(SETUP_KEY) === OS) return null;
  const { a, mode, preset, presetDone, modeOk, namesOk } = setupAdvice();
  if (modeOk !== false && namesOk && (!preset || presetDone)) return null;
  return h('div', { class: 'setup-card' },
    h('b', {}, `Set up for ${OS_NAMES[OS]}`),
    modeOk === false ? h('p', {}, rich(`Thumb keys are in ${THUMB_MODES[mode].name} mode. For ${OS_NAMES[OS]}, ${THUMB_MODES[a.mode].name} mode suits better: press ${THUMB_MODES[a.mode].keys} on the keyboard.`)) : null,
    !namesOk ? h('p', {}, `Show ${a.mac ? 'Mac' : 'Windows'} key names? `, h('button', { class: 'small-btn', onclick: () => { S.mac = a.mac; renderAll(); } }, 'Switch')) : null,
    preset && !presetDone ? h('p', {}, `The ${preset.title} preset below matches ${OS_NAMES[OS]}.`) : null,
    h('div', { class: 'row' },
      h('button', { class: 'link', onclick: (e) => openBox(e, 'setup-box') }, 'More advice'),
      h('button', { class: 'link', onclick: () => { localStorage.setItem(SETUP_KEY, OS); renderPanel(); } }, 'Hide')));
}

function renderSetup() {
  const box = $('setup');
  const { a, mode, preset, presetDone, modeOk } = setupAdvice();
  $('setup-summary').textContent = OS === 'other' ? 'Set up for your computer' : `Set up for ${OS_NAMES[OS]}`;
  if (OS === 'other') {
    box.replaceChildren(h('p', { class: 'muted' }, 'The editor couldn\'t tell which system this is. Windows thumb keys (the factory setting) suit Windows and ChromeOS, Mac thumb keys suit macOS, and PC thumb keys suit Linux.'));
    return;
  }
  const modeRow = (m) => h('tr', { class: m === a.mode ? 'rec' : '' },
    h('td', {}, h('b', {}, THUMB_MODES[m].name), m === a.mode ? h('span', { class: 'pill' }, 'Suggested') : null, m === mode ? h('span', { class: 'muted small' }, ' (current)') : null),
    h('td', {}, rich(THUMB_MODES[m].keys)),
    h('td', { class: 'small' }, { windows: 'Ctrl, Alt | Win, Ctrl', mac: 'Cmd, Option | Ctrl, Cmd; Scroll Lock = Power', pc: 'Ctrl, Alt | Alt, Ctrl' }[m]));
  box.replaceChildren(...[
    h('p', {}, `This looks like ${OS_NAMES[OS]}. Suggested setup, from Kinesis's manual:`),
    h('h3', {}, 'Thumb keys'),
    h('table', { class: 'shortcut-table' }, h('tbody', {}, ['windows', 'mac', 'pc'].map(modeRow))),
    h('p', { class: modeOk === false ? 'warn' : 'muted small' },
      mode ? modeOk ? h('span', { class: 'ok-text' }, `✓ The keyboard is in ${THUMB_MODES[mode].name} mode.`) : rich(`The keyboard is in ${THUMB_MODES[mode].name} mode. Press ${THUMB_MODES[a.mode].keys} to switch.`)
        : 'Open the keyboard drive or paste a Status Report to see which mode it is in.'),
    h('p', { class: 'muted small' }, 'Each layout keeps its own thumb mode. Switching erases custom settings on those 10 keys in the current layout (turn on “Thumb-mode keys” under the keyboard picture to see them). To use different thumb keys on two computers, make a hotkey layout for each.'),
    h('h3', {}, 'Function keys and names'),
    h('ul', { class: 'advice' },
      h('li', {}, `Key names: ${a.mac ? 'Mac (Cmd, Option)' : 'Windows (Win, Alt)'}. `, S.source && S.mac !== a.mac ? h('button', { class: 'small-btn', onclick: () => { S.mac = a.mac; renderAll(); } }, 'Switch') : null),
      preset ? h('li', {}, `${preset.title}: ${preset.description} `,
        S.source ? presetDone ? h('span', { class: 'ok-text' }, '✓ Applied') : h('button', { class: 'small-btn', onclick: () => { S.mac = a.mac; S.sel = null; S.layer = 'top'; renderAll(); openBox(null, 'panel'); } }, 'Show preset') : null) : null,
      ...a.tips.map((t) => h('li', {}, rich(t)))),
  ].filter(Boolean));
}

function select(i) {
  S.sel = i;
  S.macroDraft = null;
  const st = doc().keyState(S.layer, i);
  if (st.binding?.kind === 'taphold') S.tab = 'taphold';
  else if (S.tab === 'taphold' && !st.binding) S.tab = 'remap';
  renderAll();
  // On narrow screens the editor is below the keyboard: bring it into view.
  if (S.split) $('panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------------------------------------------------------------------------
// Key picker (used for remap, tap, hold)

function picker({ onPick, current, allowMacroOnly = false, forMacro = false }) {
  const wrap = h('div', { class: 'picker' });
  const search = h('input', { type: 'search', placeholder: 'Search keys…', 'aria-label': 'Search keys' });
  const capture = h('button', { class: 'capture' }, '⌨ Press a key');
  const list = h('div', { class: 'picker-list' });

  capture.addEventListener('click', () => {
    if (capture.classList.contains('listening')) return;
    capture.textContent = 'Press any key… (Esc twice to cancel)';
    capture.classList.add('listening');
    let escs = 0;
    const onKey = (e) => {
      // The panel was redrawn (another key selected…): stop, and don't touch the key this was for.
      if (!capture.isConnected) return window.removeEventListener('keydown', onKey, true);
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape' && ++escs < 2) return;
      window.removeEventListener('keydown', onKey, true);
      capture.classList.remove('listening');
      capture.textContent = '⌨ Press a key';
      if (escs >= 2) return;
      const t = tokenFromEvent(e);
      if (t) onPick(t);
      else toast(`That key (${e.code || e.key}) can't be assigned here. Pick it from the list instead.`, 'error');
    };
    window.addEventListener('keydown', onKey, true);
  });

  const groups = [];
  for (const k of KEYS) {
    if (k.pick === false && !(allowMacroOnly && k.macro)) continue;
    if (forMacro && k.macro === false) continue;
    let g = groups.find((x) => x.name === k.g);
    if (!g) groups.push((g = { name: k.g, keys: [] }));
    g.keys.push(k);
  }
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren(
      ...groups.map((g) => {
        const ks = g.keys.filter((k) => !q || [k.t, k.l, k.m, k.name, k.shift].some((s) => s && s.toLowerCase().includes(q)));
        if (!ks.length) return null;
        return h('div', { class: 'pgroup' },
          h('div', { class: 'pgroup-name' }, g.name),
          h('div', { class: 'pgroup-keys' },
            ks.map((k) => h('button', {
              class: `pk${current && current.toLowerCase() === k.t.toLowerCase() ? ' on' : ''}`,
              title: k.name || L(k.t),
              onclick: () => onPick(k.t),
            }, L(k.t)))));
      }).filter(Boolean),
    );
  };
  search.addEventListener('input', draw);
  draw();
  wrap.append(h('div', { class: 'picker-top' }, capture, search), list);
  return wrap;
}

// ---------------------------------------------------------------------------
// Side panel

function renderPanel() {
  const p = $('panel');
  if (S.sel == null) {
    const d = doc();
    const counts = { remap: 0, taphold: 0, macro: 0 };
    for (const e of d.entries) if (counts[e.kind] != null) counts[e.kind]++;
    const hk = hotkeyOf(S.file);
    const fileName = fileLabel(S.file);
    const findings = (S.findings || []).filter((f) => f.file === S.file);
    const serious = findings.filter((f) => f.level !== 'info').length;
    p.replaceChildren(...[
      h('h2', {}, hk ? `Hotkey layout ${hk.key.toUpperCase()}` : `${fileName} layout`),
      hk ? h('p', { class: 'muted small' }, rich(`${S.file}: a copy of the ${hk.family === 'dvorak' ? 'Dvorak' : 'QWERTY'} layout with its own changes. Load it on the keyboard with Progrm + ${hk.key.toUpperCase()} (from another ${hk.family === 'dvorak' ? 'Dvorak' : 'QWERTY'} layout).`)) : null,
      h('p', {}, `${counts.remap} remapped key(s), ${counts.taphold} tap-and-hold key(s), ${counts.macro} macro(s).`),
      serious ? h('p', { class: 'warn' }, `${serious} thing(s) in this layout may not work as expected. `, h('a', { href: '#checks-box', onclick: (e) => openBox(e, 'checks-box') }, 'See Checks')) : null,
      h('p', { class: 'muted' }, 'Click a key on the keyboard to remap it, make it a tap-and-hold key, or give it macros.'),
      h('p', { class: 'muted' }, 'The ', h('b', {}, 'Keypad layer'), ' is what the keys do while the keyboard\'s Keypad key is on.'),
      fwInfo().status === 'update'
        ? h('p', { class: 'warn' }, `Firmware ${installedVersion()} is installed; ${fwInfo().latest.version} is available. `, h('a', { href: '#firmware-box', onclick: openFirmwareBox }, 'Update…'))
        : S.version?.firmware ? h('p', { class: 'muted small' }, `Firmware ${S.version.firmware}`) : '',
      setupCard(),
      h('h3', {}, 'Presets'),
      ...presetsFor(layoutOf(S.file), platform()).map((x) => presetCard(x, d)),
      h('p', { class: 'small' }, h('a', { href: '#labels-box', onclick: (e) => openBox(e, 'labels-box') }, 'Print a label strip for the function keys…')),
      h('p', { class: 'muted small' }, S.mac ? 'Using Windows? Switch Key names to Windows above for the Windows preset.' : 'Using a Mac? Switch Key names to Mac above for the Mac preset.'),
      h('p', { class: 'muted small' }, rich(`New hotkey layouts are made on the keyboard, so it names the file correctly: turn on Power User Mode (Progrm + Shift + Esc), turn the v-Drive off, then press Progrm + F2 and the letter or number to use. ${S.layoutNames.some(hotkeyOf) ? 'Yours are in the Hotkey layouts menu above.' : ''}`)),
      h('div', { class: 'row' },
        h('button', {
          class: 'danger',
          disabled: !d.entries.some((e) => e.kind !== 'other'),
          onclick: () => {
            if (confirm(`Remove every remap and macro from ${S.file}? You can still Revert before saving.`)) {
              d.resetAll();
              renderAll();
            }
          },
        }, hk ? 'Clear this hotkey layout' : `Reset ${fileName} to factory layout`),
        hk && S.source.writable && S.source.remove ? h('button', { class: 'danger', onclick: deleteHotkeyLayout }, 'Delete this hotkey layout…') : null),
    ].filter(Boolean));
    return;
  }

  const i = S.sel;
  const layout = layoutOf(S.file);
  const def = LAYOUTS[layout][S.layer][i];
  const st = doc().keyState(S.layer, i);
  const tabs = [['remap', 'Remap'], ['taphold', 'Tap & hold'], ['macros', `Macros${st.macros.length ? ` (${st.macros.length})` : ''}`]];
  const noMacro = NO_MACRO_POSITIONS.has(i);

  const head = h('div', { class: 'panel-head' },
    h('div', {},
      h('div', { class: 'muted small' }, `${S.layer === 'kp' ? 'Keypad layer' : 'Top layer'} · file token [${positionToken(layout, S.layer, i)}]`),
      h('h2', {}, L(def))),
    h('button', { class: 'ghost', 'aria-label': 'Close', onclick: () => { S.sel = null; S.macroDraft = null; renderAll(); } }, '✕'));

  const tabBar = h('div', { class: 'tabs', role: 'tablist' },
    tabs.map(([t, label]) => h('button', {
      role: 'tab', 'aria-selected': String(S.tab === t), class: S.tab === t ? 'on' : '',
      disabled: t === 'macros' && noMacro,
      title: t === 'macros' && noMacro ? 'Modifier keys cannot trigger macros' : null,
      onclick: () => { S.tab = t; S.macroDraft = null; renderPanel(); },
    }, label)));

  let body;
  if (S.tab === 'remap') body = remapTab(i, def, st);
  else if (S.tab === 'taphold') body = tapHoldTab(i, st);
  else body = macrosTab(i, st);

  p.replaceChildren(...[
    head,
    st.duplicates ? h('p', { class: 'warn' }, 'This key is assigned more than once in the file. Saving a change here keeps only one.') : null,
    ...(S.findings || []).filter((f) => f.file === S.file && f.pos?.layer === S.layer && f.pos.index === i && f.level !== 'info')
      .map((f) => h('p', { class: 'warn' }, f.msg, ' ', f.fix ? h('button', { class: 'small-btn', onclick: () => { f.fix.apply(doc()); renderAll(); } }, f.fix.label) : null)),
    THUMB_MODE_POSITIONS[S.layer].has(i)
      ? h('p', { class: 'muted small' }, rich('One of the 10 thumb-mode keys: pressing Progrm + F5, F6 or F7 on the keyboard resets it in this layout. To keep custom thumb keys, use a hotkey layout for each computer.'))
      : null,
    tabBar,
    body,
  ].filter(Boolean));
}

// Shifted characters (! @ # …) have no key name of their own, so a remap
// can't type them (manual 7.8). A one-key macro holding Shift can.
const SHIFTED = KEYS.filter((k) => k.shift && k.pick !== false);
const shiftSteps = (t) => ['-lshift', t, '+lshift'];
const plainMacro = (st) => st.macros.find((m) => !m.triggers.length) || null;
function shiftedChar(st) {
  const m = plainMacro(st);
  if (!m || m.steps.length !== 3 || m.steps[0] !== '-lshift' || m.steps[2] !== '+lshift') return null;
  return SHIFTED.find((k) => k.t.toLowerCase() === m.steps[1].toLowerCase())?.shift || null;
}

function shiftedSection(i, st) {
  if (NO_MACRO_POSITIONS.has(i)) return null;
  const now = shiftedChar(st);
  return h('details', { class: 'shifted', open: !!now },
    h('summary', {}, 'Type a shifted character (! @ # …)'),
    h('p', { class: 'muted small' }, 'A remap can only type a key\'s unshifted character, so these are saved as a one-key macro that holds Shift.'),
    h('div', { class: 'chips' }, SHIFTED.map((k) => h('button', {
      class: `chip${now === k.shift ? ' on' : ''}`,
      title: `Shift + ${k.l}`,
      onclick: () => {
        const old = plainMacro(st);
        if (old && !shiftedChar(st) && !confirm('This key already plays a macro when pressed on its own. Replace it?')) return;
        doc().clearBinding(S.layer, i);
        const err = doc().saveMacro(S.layer, i, { triggers: [], speed: null, steps: shiftSteps(k.t) }, old);
        if (err) return toast(err, 'error');
        renderAll();
      },
    }, k.shift))));
}

function remapTab(i, def, st) {
  const b = st.binding;
  const shifted = shiftedChar(st);
  const status = shifted
    ? h('p', {}, 'Now types ', h('b', {}, shifted), h('span', { class: 'muted small' }, ' (a one-key macro).'))
    : b?.kind === 'remap'
    ? h('p', {}, 'Now types ', h('b', {}, L(b.action)), '.')
    : b?.kind === 'taphold'
      ? h('p', {}, 'Currently a tap-and-hold key. Choosing a key below replaces that.')
      : h('p', { class: 'muted' }, 'Not remapped: types ', h('b', {}, L(def)), '.');
  return h('div', { class: 'tabbody' },
    status,
    b || shifted ? h('button', { onclick: () => { doc().clearBinding(S.layer, i); if (shifted) doc().deleteEntry(plainMacro(st)); renderAll(); } }, `Reset to ${L(def)}`) : null,
    shiftedSection(i, st),
    h('h3', {}, 'Make this key type:'),
    picker({
      current: b?.kind === 'remap' ? b.action : null,
      onPick: (t) => {
        if (shifted) doc().deleteEntry(plainMacro(st));
        if (t.toLowerCase() === def.toLowerCase()) doc().clearBinding(S.layer, i);
        else doc().setRemap(S.layer, i, t);
        renderAll();
      },
    }),
  );
}

function tapHoldTab(i, st) {
  const b = st.binding?.kind === 'taphold' ? st.binding : null;
  const draft = S.thDraft && S.thDraft.pos === `${S.file}/${S.layer}/${i}`
    ? S.thDraft
    : (S.thDraft = { pos: `${S.file}/${S.layer}/${i}`, tap: b?.tap || null, hold: b?.hold || null, delay: b?.delay || DEFAULT_TAP_HOLD_DELAY, which: 'tap' });

  const slot = (which, label) => h('button', {
    class: `slot${draft.which === which ? ' on' : ''}`,
    onclick: () => { draft.which = which; renderPanel(); },
  }, h('span', { class: 'muted small' }, label), h('b', {}, draft[which] ? L(draft[which]) : 'choose…'));

  const delay = h('input', {
    type: 'number', min: 1, max: 999, value: draft.delay, 'aria-label': 'Hold delay in milliseconds',
    oninput: (e) => { draft.delay = Number(e.target.value); },
  });
  const apply = () => {
    if (!draft.tap || !draft.hold) return toast('Choose both a tap action and a hold action.', 'error');
    if (!(draft.delay >= 1 && draft.delay <= 999)) return toast('The delay must be between 1 and 999 ms.', 'error');
    doc().setTapHold(S.layer, i, draft.tap, Math.round(draft.delay), draft.hold);
    toast('Tap-and-hold set.', 'ok');
    renderAll();
  };
  return h('div', { class: 'tabbody' },
    fwOldWarning('taphold'),
    h('p', { class: 'muted' }, 'Tap the key for one action, hold it for another. Not recommended for ordinary typing keys: it adds a small delay.'),
    h('div', { class: 'slots' }, slot('tap', 'Tap'), slot('hold', 'Hold')),
    h('label', { class: 'inline' }, 'Hold after ', delay, ' ms'),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: apply }, b ? 'Update tap-and-hold' : 'Set tap-and-hold'),
      b ? h('button', { onclick: () => { doc().clearBinding(S.layer, i); S.thDraft = null; renderAll(); } }, 'Remove') : null),
    h('h3', {}, `Choose the ${draft.which} action:`),
    picker({
      current: draft[draft.which],
      onPick: (t) => {
        draft[draft.which] = t;
        if (draft.which === 'tap' && !draft.hold) draft.which = 'hold';
        renderPanel();
      },
    }),
  );
}

// ---------------------------------------------------------------------------
// Macros

const CO_TRIGGERS = ['lshift', 'rshift', 'lctrl', 'rctrl', 'lalt', 'ralt', 'lwin', 'rwin'];

function describeTriggers(triggers, def) {
  return [...triggers.map(L), L(def)].join(' + ');
}

function stepChip(s, idx, steps, rerender) {
  let cls = 'step';
  let text;
  if (s === ' ') { text = '(press/release split)'; cls += ' meta'; }
  else if (s.startsWith('-') && s.length > 1) { text = `hold ${L(s.slice(1))}`; cls += ' down'; }
  else if (s.startsWith('+') && s.length > 1) { text = `release ${L(s.slice(1))}`; cls += ' up'; }
  else { text = L(s); if (!findKey(s)) cls += ' unknown'; }
  return h('span', { class: cls },
    text,
    h('button', { class: 'x', title: 'Remove', 'aria-label': `Remove ${text}`, onclick: () => { steps.splice(idx, 1); rerender(); } }, '×'));
}

function macrosTab(i, st) {
  const def = LAYOUTS[layoutOf(S.file)][S.layer][i];
  if (!S.macroDraft) {
    return h('div', { class: 'tabbody' },
      st.macros.length
        ? h('ul', { class: 'macro-list' }, st.macros.map((m) => h('li', {},
          h('div', {},
            h('b', {}, describeTriggers(m.triggers, def)),
            h('div', { class: 'muted small' }, `${countKeystrokes(m.steps)} keystrokes${m.speed ? ` · speed ${m.speed}` : ''}`)),
          h('div', { class: 'row' },
            h('button', { onclick: () => { S.macroDraft = { entry: m, triggers: [...m.triggers], speed: m.speed, steps: [...m.steps] }; renderPanel(); } }, 'Edit'),
            h('button', { class: 'danger', onclick: () => { if (confirm('Delete this macro?')) { doc().deleteEntry(m); renderAll(); } } }, 'Delete')))))
        : h('p', { class: 'muted' }, 'No macros on this key yet.'),
      h('p', { class: 'muted small' }, `A key can play up to ${MAX_MACROS_PER_KEY} macros, each started by a different combination of modifier keys (for example Ctrl + D and Alt + D).`),
      h('button', {
        class: 'primary',
        disabled: st.macros.length >= MAX_MACROS_PER_KEY,
        onclick: () => { S.macroDraft = { entry: null, triggers: [], speed: null, steps: [] }; renderPanel(); },
      }, 'New macro'));
  }

  const d = S.macroDraft;
  const rerender = () => renderPanel();
  const trig = h('div', { class: 'chips' },
    CO_TRIGGERS.map((t) => {
      const on = d.triggers.includes(t);
      return h('button', {
        class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on),
        onclick: () => {
          if (on) d.triggers = d.triggers.filter((x) => x !== t);
          else if (d.triggers.length >= 3) return toast('Up to 3 co-trigger keys.', 'error');
          else d.triggers.push(t);
          rerender();
        },
      }, L(t));
    }));

  const speed = h('select', {
    'aria-label': 'Playback speed',
    onchange: (e) => { d.speed = e.target.value ? Number(e.target.value) : null; },
  },
  h('option', { value: '' }, 'Keyboard default'),
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => h('option', { value: n, selected: d.speed === n }, `Speed ${n}${n === 1 ? ' (slowest)' : n === 9 ? ' (fastest)' : ''}`)));

  const n = countKeystrokes(d.steps);
  const steps = h('div', { class: `steps-box${n > MAX_MACRO_KEYSTROKES ? ' over' : ''}` },
    d.steps.length ? d.steps.map((s, idx) => stepChip(s, idx, d.steps, rerender)) : h('span', { class: 'muted' }, 'Empty. Record, type text, or add keys below.'));

  // Recorder
  const rec = h('button', { class: 'capture' }, '● Record keystrokes');
  // The same click that stops a recording must not start another one.
  rec.addEventListener('click', () => { if (!rec.classList.contains('listening')) startRecording(rec, d, rerender); });

  // Type text
  const textIn = h('input', { type: 'text', placeholder: 'Type text to add, e.g. Best regards,', 'aria-label': 'Text to add' });
  const addText = () => {
    const { steps: add, skipped } = textToSteps(textIn.value, SHIFT_MAP);
    d.steps.push(...add);
    if (skipped.length) toast(`Skipped characters with no key: ${[...new Set(skipped)].join(' ')}`, 'error');
    textIn.value = '';
    rerender();
  };
  textIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addText(); } });

  // Shortcuts
  const cmd = S.mac ? 'lwin' : 'lctrl';
  const shortcuts = [
    ['Copy', [`-${cmd}`, 'c', `+${cmd}`]], ['Paste', [`-${cmd}`, 'v', `+${cmd}`]], ['Cut', [`-${cmd}`, 'x', `+${cmd}`]],
    ['Select all', [`-${cmd}`, 'a', `+${cmd}`]], ['Undo', [`-${cmd}`, 'z', `+${cmd}`]],
    ['Short delay', ['d125']], ['Long delay', ['d500']],
  ];

  // Raw editing for power users
  const raw = h('textarea', { rows: 3, spellcheck: false, 'aria-label': 'Macro as file text' }, d.steps.map((s) => `{${s}}`).join(''));
  const applyRaw = () => {
    const v = raw.value.trim();
    const parts = [...v.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
    if (v.replace(/\{[^}]*\}/g, '').trim()) {
      return toast('Use the {token} format, e.g. {-lshift}{h}{+lshift}{i}', 'error');
    }
    d.steps = parts;
    rerender();
  };

  const saveIt = () => {
    if (n > MAX_MACRO_KEYSTROKES) return toast(`Macros are limited to about ${MAX_MACRO_KEYSTROKES} keystrokes.`, 'error');
    const err = doc().saveMacro(S.layer, i, d, d.entry);
    if (err) return toast(err, 'error');
    S.macroDraft = null;
    toast('Macro saved (not yet written to the keyboard).', 'ok');
    renderAll();
  };

  return h('div', { class: 'tabbody macro-edit' },
    h('h3', {}, 'Trigger'),
    h('p', { class: 'muted small' }, 'Hold these with the key to play the macro (optional):'),
    trig,
    h('p', {}, 'Plays on: ', h('b', {}, describeTriggers(d.triggers, def))),
    h('h3', {}, 'Keystrokes ', h('span', { class: 'muted small' }, `${n} / ~${MAX_MACRO_KEYSTROKES}`)),
    steps,
    h('div', { class: 'row' }, rec, h('button', { disabled: !d.steps.length, onclick: () => { d.steps = []; rerender(); } }, 'Clear')),
    h('div', { class: 'row' }, textIn, h('button', { onclick: addText }, 'Add text')),
    h('div', { class: 'chips' }, shortcuts.map(([label, add]) => h('button', { class: 'chip', onclick: () => { d.steps.push(...add); rerender(); } }, label))),
    h('details', {}, h('summary', {}, 'Add a key from the list'),
      picker({ allowMacroOnly: true, forMacro: true, onPick: (t) => { d.steps.push(t); rerender(); } })),
    h('details', {}, h('summary', {}, 'Edit as text'), raw, h('button', { onclick: applyRaw }, 'Apply text')),
    h('label', { class: 'inline' }, 'Playback speed ', speed),
    h('div', { class: 'row sticky' },
      h('button', { class: 'primary', onclick: saveIt }, 'Save macro'),
      h('button', { onclick: () => { S.macroDraft = null; rerender(); } }, 'Cancel')),
  );
}

function startRecording(btn, d, rerender) {
  btn.textContent = '■ Recording… press keys, click here to stop';
  btn.classList.add('listening');
  const down = new Set();
  const start = d.steps.length;
  const onDown = (e) => {
    if (!btn.isConnected) return cleanup(); // the panel changed: stop listening
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    const t = tokenFromEvent(e);
    if (!t) return;
    if (MODIFIER_TOKENS.has(t)) {
      if (!down.has(t)) { down.add(t); d.steps.push(`-${t}`); }
    } else {
      d.steps.push(t);
    }
    paint();
  };
  const onUp = (e) => {
    if (!btn.isConnected) return cleanup();
    e.preventDefault();
    const t = tokenFromEvent(e);
    if (!t || !MODIFIER_TOKENS.has(t) || !down.has(t)) return;
    down.delete(t);
    // A modifier pressed and released on its own is a single tap: {lshift}
    if (d.steps[d.steps.length - 1] === `-${t}`) d.steps[d.steps.length - 1] = t;
    else d.steps.push(`+${t}`);
    paint();
  };
  const paint = () => {
    const box = btn.closest('.macro-edit')?.querySelector('.steps-box');
    if (box) box.replaceChildren(...d.steps.map((s, idx) => stepChip(s, idx, d.steps, rerender)));
  };
  const cleanup = () => {
    window.removeEventListener('keydown', onDown, true);
    window.removeEventListener('keyup', onUp, true);
    btn.removeEventListener('click', stop);
  };
  const stop = (e) => {
    if (e && !btn.contains(e.target)) return;
    cleanup();
    for (const t of down) d.steps.push(`+${t}`); // release anything still held
    if (d.steps.length === start) toast('Nothing recorded.');
    rerender();
  };
  window.addEventListener('keydown', onDown, true);
  window.addEventListener('keyup', onUp, true);
  setTimeout(() => btn.addEventListener('click', stop), 0);
}

// ---------------------------------------------------------------------------
// Settings, problems, preview

function renderSettings() {
  const box = $('settings');
  if (!S.state) {
    box.replaceChildren(h('p', { class: 'muted' }, 'state.txt was not loaded, so settings are unavailable.'));
    return;
  }
  const locked = S.version && S.version.firmware && !S.version.canEditSettings;
  const rows = SETTINGS.map((s) => {
    const v = S.state.get(s.key);
    let input;
    if (s.type === 'toggle') {
      input = h('input', {
        type: 'checkbox', checked: S.state.isOn(s.key), disabled: locked,
        onchange: (e) => { S.state.set(s.key, e.target.checked ? s.on : s.off); renderToolbar(); renderPreview(); },
      });
    } else if (s.type === 'range') {
      const out = h('output', {}, v ?? '–');
      input = h('span', { class: 'range' },
        h('input', {
          type: 'range', min: s.min, max: s.max, value: v ?? s.min, disabled: locked,
          oninput: (e) => { out.textContent = e.target.value; S.state.set(s.key, e.target.value); renderToolbar(); renderPreview(); },
        }), out);
    } else {
      input = h('select', {
        disabled: locked,
        onchange: (e) => { S.state.set(s.key, e.target.value); renderToolbar(); renderPreview(); },
      }, (s.key === 'startup_file' ? S.layoutNames : s.options).map((o) => h('option', { value: o, selected: (v || '').toLowerCase() === o.toLowerCase() }, isLayoutFile(o) && hotkeyOf(o) ? `${o} (${fileLabel(o)})` : o)));
    }
    return h('label', { class: 'setting' }, h('span', {}, s.label, s.help ? h('small', {}, s.help) : null), input);
  });
  box.replaceChildren(...[
    locked ? h('p', { class: 'warn' }, 'This keyboard has 2MB firmware. The official app only allows changing these settings on 4MB firmware, so they are read-only here.') : null,
    ...rows,
    currentThumbMode() ? h('p', { class: 'muted small' }, rich(`Thumb key mode: ${THUMB_MODES[currentThumbMode()].name}. It is set on the keyboard: Progrm + F7 Windows, Progrm + F5 Mac, Progrm + F6 PC.`)) : null,
  ].filter(Boolean));
}

function renderProblems() {
  const bad = doc().unreadable();
  $('problems-box').hidden = !bad.length;
  $('problems').replaceChildren(
    h('ul', { class: 'problems' }, bad.map((e) => h('li', {}, h('code', {}, e.raw), h('span', { class: 'muted small' }, ` ${e.problem}`)))));
}

function renderPreview() {
  const items = [];
  for (const name of S.layoutNames) {
    const d = S.docs[name];
    items.push(h('div', { class: 'pv' }, h('div', { class: 'pv-name' }, `active/${name}`, d.changed ? h('span', { class: 'dot' }, ' (changed)') : null),
      h('pre', {}, d.toText() || '(empty: factory layout)')));
  }
  if (S.state) items.push(h('div', { class: 'pv' }, h('div', { class: 'pv-name' }, 'active/state.txt', S.state.changed ? h('span', { class: 'dot' }, ' (changed)') : null), h('pre', {}, S.state.toText())));
  $('preview').replaceChildren(...items);
}

// ---------------------------------------------------------------------------
// Firmware: check the installed version and guide an update

const fwInfo = () => checkFirmware(S.version?.firmware);
const installedVersion = () => fwInfo().fw?.version || null;

/** True when the installed firmware is known to be older than `min`. */
function firmwareTooOld(min) {
  const v = installedVersion();
  return !!v && compareVersions(v, min) < 0;
}

function fwOldWarning(featureKey) {
  const req = FEATURE_MIN[featureKey];
  if (!firmwareTooOld(req.version)) return null;
  return h('p', { class: 'warn' },
    `${req.label} need firmware ${req.version} or newer; this keyboard has ${installedVersion()}. `,
    h('a', { href: '#firmware-box', onclick: openFirmwareBox }, 'Update the firmware'), ' first, or the keyboard will ignore it.');
}

function openFirmwareBox(e) {
  e?.preventDefault();
  const box = $('firmware-box');
  box.open = true;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderFirmware() {
  const box = $('firmware');
  const summary = $('firmware-summary');
  const info = fwInfo();
  const fw = info.fw;
  const needs = featuresNeedingUpdate(S.docs, fw?.version || null);
  const updateAvailable = info.status === 'update';
  summary.replaceChildren('Firmware', updateAvailable ? h('span', { class: 'pill' }, 'Update available') : '');

  if (!S.source || !S.version?.firmware) {
    box.replaceChildren(
      h('p', {}, 'version.txt was not loaded, so the installed firmware is unknown.'),
      h('p', { class: 'muted small' }, 'Open the keyboard drive (or choose version.txt along with the layout files) to check. You can also type a status report with Progrm + Esc in a text editor.'),
      h('p', {}, h('a', { href: FIRMWARE_PAGE, target: '_blank', rel: 'noopener' }, 'Kinesis firmware page')));
    return;
  }

  const statusText = {
    current: ['ok', 'Up to date'],
    update: ['update', `Update available: ${info.latest?.version}`],
    newer: ['ok', 'Newer than the latest release this editor knows about'],
    'unknown-region': ['info', `This editor only tracks US firmware. Check Kinesis's page for ${fw.region?.toUpperCase() || 'your'} keyboards.`],
    unknown: ['info', 'Unrecognised version'],
  }[info.status];

  const rows = [
    ['Installed', `${fw?.version ?? S.version.firmware}${fw?.region ? ` (${fw.region.toUpperCase()}` : ''}${fw?.size ? `, ${fw.size})` : fw?.region ? ')' : ''}${fw?.date ? `, built ${fw.date}` : ''}`],
    info.latest ? ['Latest release', `${info.latest.version}, ${info.latest.released}. ${info.latest.notes}`] : null,
  ].filter(Boolean);

  const parts = [
    h('div', { class: `fw-status ${statusText[0]}` }, statusText[1]),
    h('table', { class: 'fw-table' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v))))),
    h('p', { class: 'muted small' }, `Latest version as listed on Kinesis's site when this editor was last updated (${LATEST_CHECKED}). `,
      h('a', { href: FIRMWARE_PAGE, target: '_blank', rel: 'noopener' }, 'Check Kinesis\'s page'), ' for anything newer.'),
  ];

  if (needs.length) {
    parts.push(h('div', { class: 'warn' },
      h('b', {}, 'Your layouts use features this firmware doesn\'t support:'),
      h('ul', {}, needs.map((n) => h('li', {}, `${n.label} (needs ${n.needs}) in ${n.files.join(', ')}`)))));
  }

  if (updateAvailable || info.status === 'unknown-region' || S.fwOpen) parts.push(updateWizard(info));
  else parts.push(h('button', { onclick: () => { S.fwOpen = true; renderFirmware(); } }, 'Install a firmware file anyway…'));

  box.replaceChildren(...parts);
}

function updateWizard(info) {
  const fw = info.fw;
  const src = S.source;
  const direct = src.kind === 'drive' && src.canWriteFirmware;
  const powerUser = S.state ? /^true$/i.test(S.state.get('power_user') || '') : null;
  const step = (done, title, ...body) => h('li', { class: done ? 'done' : '' }, h('b', {}, title), ...body);

  const fileInput = h('input', {
    type: 'file', accept: '.upd',
    onchange: (e) => {
      const f = e.target.files[0];
      S.fwFile = f || null;
      S.fwCheck = f ? checkFirmwareFile(f, fw) : null;
      S.fwCopied = null;
      renderFirmware();
    },
  });
  const check = S.fwCheck;
  const fileOk = S.fwFile && check && !check.errors.length;

  const copy = async () => {
    try {
      const n = await src.writeFirmware(S.fwFile);
      S.fwCopied = n;
      toast('Firmware copied to firmware/update.upd and checked.', 'ok');
    } catch (err) {
      toast(`Couldn't copy the firmware: ${err.message}`, 'error', 10000);
    }
    renderFirmware();
  };

  return h('div', { class: 'fw-wizard' },
    h('h3', {}, 'Update the firmware ', h('span', { class: 'pill beta' }, 'Beta')),
    h('p', { class: 'muted small' }, 'Following Kinesis\'s instructions. The editor does the file work; two steps happen on the keyboard itself.'),
    h('p', { class: 'muted small' }, 'Beta: this guide hasn\'t yet been confirmed on a real keyboard. It only copies Kinesis\'s file and follows their steps, but if anything differs from what you see, stop and use ',
      h('a', { href: 'https://kinesis-ergo.com/support/advantage2/#firmware-updates', target: '_blank', rel: 'noopener' }, 'Kinesis\'s instructions'), ', and please ',
      h('a', { href: 'https://github.com/pollotec/smartset-web/issues', target: '_blank', rel: 'noopener' }, 'report it'), '.'),
    h('ol', { class: 'fw-steps' },
      step(false, 'Back up your layouts. ',
        'An update keeps them, but a hard reset (only needed if the update goes wrong) resets them. ',
        h('button', { onclick: backup }, 'Download backup')),
      step(false, 'Download the firmware from Kinesis. ',
        info.download
          ? h('a', { href: info.download, target: '_blank', rel: 'noopener' }, `Advantage2 ${fw.size} US firmware ${info.latest.version}`)
          : h('a', { href: FIRMWARE_PAGE, target: '_blank', rel: 'noopener' }, 'Kinesis firmware page'),
        fw?.size ? ` (your keyboard is ${fw.size}; the other size won't install). ` : '. ',
        'The password is the 5-digit model number on the label under the keyboard. Unzip the download to get a .upd file.'),
      step(fileOk, 'Choose the .upd file. ', fileInput,
        check ? h('div', {}, check.errors.map((m) => h('p', { class: 'error' }, m)), check.warnings.map((m) => h('p', { class: 'warn' }, m))) : null,
        fileOk ? h('p', { class: 'muted small' }, `${S.fwFile.name}, ${Math.round(S.fwFile.size / 1024)} KB`) : null),
      step(powerUser === true, 'Turn on Power User mode. ',
        powerUser === true ? 'Already on.' : 'Press Progrm + Shift + Esc (all four lights flash four times).'),
      step(!!S.fwCopied, 'Copy it to the keyboard. ',
        direct
          ? h('button', { class: 'primary', disabled: !fileOk, onclick: copy }, S.fwCopied ? 'Copied ✓ (copy again)' : 'Copy to firmware/update.upd')
          : h('span', {},
            src.kind === 'drive'
              ? 'You opened the “active” folder, so this page can\'t reach the “firmware” folder next to it. Use Open keyboard drive again and pick the drive itself, or copy'
              : 'Copy',
            ' the .upd file into the drive\'s “firmware” folder and rename it ', h('code', {}, 'update.upd'), '. ',
            fileOk ? h('button', { onclick: () => download('update.upd', S.fwFile) }, 'Download as update.upd') : null)),
      step(false, 'Eject the drive, then start the update. ',
        'Eject it in Finder or File Explorer so the file is fully written, then press ', h('kbd', {}, 'Progrm'), ' + ', h('kbd', {}, 'Shift'), ' + ', h('kbd', {}, 'U'),
        '. All four lights flash four times. ', h('b', {}, 'Don\'t unplug the keyboard or type for about 12 seconds.')),
      step(false, 'Check it worked. ',
        'Tap the Keypad key: when its light comes on, the keyboard is ready. Turn the v-Drive on with Progrm + F1 and open it here again to see the new version. ',
        'If the keyboard hasn\'t woken up after 15 seconds, unplug it and hold Progrm + F9 while plugging it back in (hard reset), then restore your backup.')),
  );
}

// ---------------------------------------------------------------------------
// Label strip generator

const STRIP_KEY = 'adv2-label-strip';
S.strip = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(STRIP_KEY) || 'null');
    const opts = { ...DEFAULT_STRIP, ...saved?.opts };
    // 1.0.x saved the first measurements with a 110% scale: same printed size as the new 100% defaults.
    if (opts.scale === 110 && opts.iconW === 0.25 && opts.gap === 0.1875 && opts.height === 0.2) {
      Object.assign(opts, { iconW: DEFAULT_STRIP.iconW, gap: DEFAULT_STRIP.gap, height: DEFAULT_STRIP.height, scale: 100 });
    }
    return { opts, overrides: saved?.overrides || {} };
  } catch {
    return { opts: { ...DEFAULT_STRIP }, overrides: {} };
  }
})();
const saveStrip = () => localStorage.setItem(STRIP_KEY, JSON.stringify(S.strip));

function stripPage() {
  const slots = {};
  for (const [side, list] of Object.entries(STRIP_POSITIONS)) slots[side] = list.map(stripSlot);
  return pageSvg(slots, S.strip.opts);
}

function saveBlob(name, blob) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

async function stripPng(dpi) {
  const { svg, w, h: ht } = stripPage();
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.round(w * dpi);
  c.height = Math.round(ht * dpi);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

function printStrip() {
  const { svg, w, h: ht } = stripPage();
  const frame = h('iframe', { style: { position: 'fixed', width: '0', height: '0', border: '0', right: '0', bottom: '0' } });
  document.body.append(frame);
  const d = frame.contentDocument;
  d.open();
  d.write(`<!DOCTYPE html><title>Advantage2 function key labels</title><style>@page{size:${w}in ${ht}in;margin:0}html,body{margin:0}svg{display:block;width:${w}in;height:${ht}in}</style>${svg}`);
  d.close();
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  }, 250);
}

function renderLabels() {
  const box = $('labels');
  if (!S.source) return box.replaceChildren();
  const o = S.strip.opts;
  const set = (k, v) => { o[k] = v; saveStrip(); renderLabels(); };
  const num = (k, label, step, min, max, unit) => h('label', { class: 'field' }, h('span', {}, label),
    h('span', { class: 'with-unit' }, h('input', { type: 'number', step, min, max, value: o[k], onchange: (e) => { const v = parseFloat(e.target.value); if (v >= min && v <= max) set(k, v); else renderLabels(); } }), unit));
  const { svg, fits, w: pageW, h: pageH, content } = stripPage();
  const preview = h('div', { class: 'strip-preview' });
  preview.innerHTML = svg;
  // Crop the preview to the strips and ruler: the empty paper around them is just space.
  const y0 = Math.max(0, content.top - 0.12);
  const y1 = Math.min(pageH, content.bottom + 0.12);
  const shown = preview.querySelector('svg');
  shown.setAttribute('viewBox', `0 ${y0} ${pageW} ${y1 - y0}`);
  shown.removeAttribute('height');
  shown.removeAttribute('width');
  const size = stripSize(o);
  const layout = layoutOf(S.file);

  const slotRow = (i) => {
    const ov = S.strip.overrides[i];
    const auto = iconFor(i);
    const value = ov?.none ? 'none' : ov?.text != null ? 'text' : ov?.icon ? `icon:${ov.icon}` : 'auto';
    const sel = h('select', {
      'aria-label': `Label for ${L(LAYOUTS[layout].top[i])}`,
      onchange: (e) => {
        const v = e.target.value;
        if (v === 'auto') delete S.strip.overrides[i];
        else if (v === 'none') S.strip.overrides[i] = { none: true };
        else if (v === 'text') S.strip.overrides[i] = { text: L(LAYOUTS[layout].top[i]) };
        else S.strip.overrides[i] = { icon: v.slice(5) };
        saveStrip(); renderAll();
      },
    },
    h('option', { value: 'auto', selected: value === 'auto' }, auto ? `Automatic: ${ICONS[auto].label}` : 'Automatic: blank'),
    h('option', { value: 'none', selected: value === 'none' }, 'Blank'),
    h('option', { value: 'text', selected: value === 'text' }, 'Text…'),
    h('optgroup', { label: 'Icons' }, Object.entries(ICONS).map(([id, ic]) => h('option', { value: `icon:${id}`, selected: value === `icon:${id}` }, ic.label))));
    const slot = stripSlot(i);
    return h('tr', {},
      h('th', {}, L(LAYOUTS[layout].top[i])),
      h('td', { class: 'slot-icon' }, slot?.icon ? iconEl(slot.icon) : slot?.text ? h('span', { class: 'fn-text' }, slot.text) : ''),
      h('td', {}, sel, value === 'text' ? h('input', { type: 'text', maxlength: 6, value: ov.text, class: 'slot-text', 'aria-label': 'Label text',
        onchange: (e) => { S.strip.overrides[i] = { text: e.target.value }; saveStrip(); renderAll(); } }) : null));
  };

  box.replaceChildren(
    h('p', { class: 'muted small' }, 'A strip of icons to print and stick under each half\'s function keys, showing what they do now. Icons follow your layout automatically; change any of them below.'),
    preview,
    fits ? '' : h('p', { class: 'warn' }, 'This doesn\'t fit the page. Pick a bigger page, fewer copies or a smaller scale.'),
    h('div', { class: 'row strip-actions' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Strip colours' },
        [[false, 'Black on white'], [true, 'White on black']].map(([v, t]) => h('button', { class: !!o.invert === v ? 'on' : '', 'aria-pressed': String(!!o.invert === v), onclick: () => set('invert', v) }, t))),
      h('button', { class: 'primary', onclick: printStrip }, 'Print…'),
      h('button', { onclick: () => saveBlob('advantage2-function-labels.svg', new Blob([svg], { type: 'image/svg+xml' })) }, 'Download SVG'),
      h('button', { onclick: async () => saveBlob('advantage2-function-labels.png', await stripPng(o.page === 'label-4x6' ? 203 : 300)) }, 'Download PNG')),
    h('p', { class: 'muted small' }, `Print at 100% (“Actual size”), not “Fit to page”. The SVG can be edited in Inkscape, Illustrator, Affinity, Figma or Canva. The PNG is ${o.page === 'label-4x6' ? '203' : '300'} dpi${o.page === 'label-4x6' ? ', the resolution of most 4×6 thermal label printers' : ''}.`),
    h('details', { class: 'strip-settings' }, h('summary', {}, 'Page and size'),
      h('div', { class: 'strip-grid' },
        h('label', { class: 'field' }, h('span', {}, 'Paper'), h('select', { onchange: (e) => set('page', e.target.value) },
          Object.entries(PAGES).map(([id, p]) => h('option', { value: id, selected: o.page === id }, p.label)))),
        num('copies', 'Copies', 1, 1, 20, 'sets'),
        num('iconW', 'Key width', 0.01, 0.1, 1, 'in'),
        num('gap', 'Gap between keys', 0.005, 0, 1, 'in'),
        num('height', 'Strip height', 0.01, 0.1, 1, 'in'),
        num('iconSize', 'Icon size', 5, 50, 120, '%'),
        num('scale', 'Scale', 1, 50, 200, '%'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.outline, onchange: (e) => set('outline', e.target.checked) }), 'Cut outline'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.ruler, onchange: (e) => set('ruler', e.target.checked) }), '1-inch check ruler')),
      h('p', { class: 'muted small' }, `Each strip prints ${size.w.toFixed(2)} × ${size.h.toFixed(2)} in. `,
        h('button', { class: 'link', onclick: () => { S.strip.opts = { ...DEFAULT_STRIP }; saveStrip(); renderLabels(); } }, 'Reset sizes'))),
    h('details', { class: 'strip-settings' }, h('summary', {}, 'Choose icons'),
      h('div', { class: 'strip-slots' },
        Object.entries(STRIP_POSITIONS).map(([side, list]) => h('table', { class: 'slot-table' },
          h('caption', {}, side === 'left' ? 'Left strip' : 'Right strip'), h('tbody', {}, list.map(slotRow))))),
      Object.keys(S.strip.overrides).length
        ? h('button', { onclick: () => { S.strip.overrides = {}; saveStrip(); renderAll(); } }, 'Use automatic icons for all keys')
        : ''),
  );
}

// ---------------------------------------------------------------------------
// Checks: things in the files the keyboard handles badly (see checks.js)

const LEVEL = { error: ['!', 'Problem'], warn: ['▲', 'Warning'], info: ['i', 'Note'] };

function showKey(file, pos) {
  S.file = file;
  if (pos) { S.layer = pos.layer; S.sel = pos.index; } else S.sel = null;
  S.macroDraft = null;
  renderAll();
  $('board').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderChecks() {
  const box = $('checks');
  const all = S.findings || [];
  const serious = all.filter((f) => f.level !== 'info').length;
  $('checks-summary').replaceChildren('Checks', serious ? h('span', { class: 'pill' }, `${serious} to look at`) : all.length ? h('span', { class: 'pill beta' }, `${all.length} note(s)`) : '');
  if (!all.length) {
    box.replaceChildren(h('p', { class: 'ok-text' }, `✓ Nothing found that the keyboard would handle badly, in ${S.layoutNames.length} layout file(s).`),
      h('p', { class: 'muted small' }, 'The editor checks for repeated remaps, delays the keyboard can\'t play, macros on modifier keys, unknown key names and similar, using the rules in Kinesis\'s manual.'));
    return;
  }
  const order = { error: 0, warn: 1, info: 2 };
  box.replaceChildren(
    h('p', { class: 'muted small' }, 'Rules from Kinesis\'s manual. Fixes change the editor only; nothing reaches the keyboard until you save.'),
    h('ul', { class: 'findings' }, [...all].sort((a, b) => order[a.level] - order[b.level]).map((f) => h('li', {},
      h('span', { class: `lvl ${f.level}`, title: LEVEL[f.level][1], 'aria-label': LEVEL[f.level][1] }, LEVEL[f.level][0]),
      h('div', { class: 'body' },
        h('div', {}, h('span', { class: 'muted small' }, `${isLayoutFile(f.file) ? fileLabel(f.file) : f.file} · `), f.msg),
        h('div', { class: 'acts' },
          isLayoutFile(f.file) && f.pos ? h('button', { class: 'small-btn', onclick: () => showKey(f.file, f.pos) }, 'Show key') : null,
          f.fix ? h('button', { class: 'small-btn', onclick: () => { f.fix.apply(S.docs[f.file]); renderAll(); toast('Fixed in the editor. Save to put it on the keyboard.', 'ok'); } }, f.fix.label) : null))))));
}

// ---------------------------------------------------------------------------
// Status Report (Progrm + Esc): works without opening the drive

function renderReport() {
  const box = $('report');
  const input = h('textarea', {
    class: 'report-in', spellcheck: false, placeholder: 'Click here, then press Progrm + Esc on the keyboard. The report types itself in.',
    'aria-label': 'Status Report text',
    oninput: () => { S.reportText = input.value; S.report = parseStatusReport(input.value); paint(); },
  }, S.reportText || '');
  const out = h('div', {});
  const paint = () => {
    const r = S.report;
    if (!r) {
      out.replaceChildren(S.reportText?.trim() ? h('p', { class: 'warn' }, 'That doesn\'t look like a Status Report. It starts with “Model>” and “Firmware>”. If it came out garbled, see Troubleshooting.') : '');
      return;
    }
    const fw = checkFirmware(r.firmware);
    const rows = [
      ['Model', r.model], ['Firmware', r.firmware], ['Active layout', r.layout],
      ['Thumb keys', r.thumbMode ? THUMB_MODES[r.thumbMode].name : null],
      ['Macro speed', r.macroSpeed === 0 ? '0 (macros off)' : r.macroSpeed],
      ['Status report speed', r.statusSpeed], ['Key clicks', r.keyClick == null ? null : r.keyClick ? 'On' : 'Off'],
      ['Toggle tones', r.toggleTone == null ? null : r.toggleTone ? 'On' : 'Off'],
      ['Macros / remaps', r.macros != null ? `${r.macros} macros, ${r.remaps ?? '?'} remapped keys (in the active layout)` : null],
      ['Power User Mode', r.powerUser ? 'On' : 'Off'],
    ].filter(([, v]) => v != null && v !== '');
    const advice = [];
    if (fw.status === 'update') advice.push(h('li', { class: 'warn' }, `Firmware ${fw.latest.version} is available (yours is ${fw.fw.version}). `, S.source ? h('a', { href: '#firmware-box', onclick: openFirmwareBox }, 'Update…') : h('a', { href: FIRMWARE_PAGE, target: '_blank', rel: 'noopener' }, 'Kinesis firmware page')));
    else if (fw.status === 'current') advice.push(h('li', { class: 'ok-text' }, `✓ Firmware ${fw.fw.version} is the latest release.`));
    else if (fw.status === 'unknown-region') advice.push(h('li', {}, 'This editor only tracks US firmware; check Kinesis\'s page for your keyboard.'));
    const a = osAdvice(OS);
    if (r.thumbMode && OS !== 'other' && r.thumbMode !== a.mode) advice.push(h('li', {}, rich(`Thumb keys are in ${THUMB_MODES[r.thumbMode].name} mode; for ${OS_NAMES[OS]}, ${THUMB_MODES[a.mode].name} mode is suggested (${THUMB_MODES[a.mode].keys}).`)));
    if (r.macroSpeed === 0) advice.push(h('li', {}, rich('Macros are turned off. Press Progrm + F10, then a number 1–9, to turn them on.')));
    if (!r.powerUser) advice.push(h('li', {}, rich('Power User Mode is off. To open the v-Drive here, press Progrm + Shift + Esc first, then Progrm + F1.')));
    if (/2mb/i.test(r.firmware || '')) advice.push(h('li', {}, 'This is an older 2MB keyboard: see “Older 2MB keyboards” in Troubleshooting before editing files.'));
    const d = r.layout && S.docs[S.layoutNames.find((n) => n.toLowerCase() === r.layout.toLowerCase())];
    if (d && r.macros != null) {
      const fileMacros = d.entries.filter((e) => e.kind === 'macro').length;
      const fileRemaps = d.entries.filter((e) => e.kind === 'remap' || e.kind === 'taphold').length;
      if (fileMacros !== r.macros || (r.remaps != null && fileRemaps !== r.remaps)) {
        advice.push(h('li', {}, `The keyboard reports ${r.macros} macros and ${r.remaps} remaps in ${r.layout}; the file open here has ${fileMacros} and ${fileRemaps}. If you saved changes, the keyboard hasn't read them yet: eject the drive and press `, h('b', {}, 'Progrm + F1'), '. (Counts can also differ slightly in how the keyboard tallies thumb-mode keys.)'));
      } else advice.push(h('li', { class: 'ok-text' }, `✓ The keyboard's counts match ${r.layout} as opened here.`));
    } else if (r.layout && S.source && !d) advice.push(h('li', {}, `The keyboard is using ${r.layout}, which isn't open here.`));
    out.replaceChildren(
      h('table', { class: 'fw-table' }, h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, String(v)))))),
      advice.length ? h('ul', { class: 'advice' }, advice) : '');
    renderSetupIfOpen();
  };
  box.replaceChildren(
    h('p', { class: 'muted small' }, 'The Status Report is how the keyboard tells you its settings, and it works without the v-Drive. Click in the box below, press ', h('b', {}, 'Progrm + Esc'), ' and wait for it to finish typing.'),
    input, out);
  paint();
}

const renderSetupIfOpen = () => { if (!S.source) renderSetup(); };

// ---------------------------------------------------------------------------
// Troubleshooting and shortcuts (from Kinesis's manual)

function renderTrouble() {
  const action = (id) => {
    if (id === 'backup') {
      return h('button', { class: 'small-btn', disabled: !S.source, title: S.source ? null : 'Open the keyboard drive first', onclick: backup }, 'Download a backup of the open files');
    }
    if (id === 'slowStatus') {
      const cur = Number(S.state?.get('status_play_speed') ?? NaN);
      return h('button', {
        class: 'small-btn', disabled: !S.state || !(cur > 1), title: S.state ? null : 'Open the keyboard drive first',
        onclick: () => { S.state.set('status_play_speed', String(cur - 1)); renderAll(); toast(`Status report speed set to ${cur - 1}. Save to put it on the keyboard.`, 'ok'); },
      }, Number.isFinite(cur) ? `Slow it down (now ${cur})` : 'Slow it down');
    }
    return null;
  };
  $('trouble').replaceChildren(
    h('p', { class: 'muted small' }, 'From Kinesis\'s Advantage2 manual. For anything else, ', h('a', { href: 'https://kinesis-ergo.com/support/advantage2/', target: '_blank', rel: 'noopener' }, 'Kinesis support'), ' helps original owners for free.'),
    ...TROUBLES.map((t) => h('details', { class: 'trouble' },
      h('summary', {}, t.title),
      h('ol', {}, t.steps.map((x) => h('li', {}, rich(x)))),
      t.actions ? h('div', { class: 'row' }, t.actions.map(action)) : null)));
}

function shortcutRows() {
  return SHORTCUTS.map((g) => [g.group, g.items.map((it) => [
    it.keys, it.what, it.risk, it.note,
  ])]);
}

function renderShortcuts() {
  const kbds = (keys) => keys.flatMap((k, i) => [i ? h('span', { class: 'plus' }, /^while/.test(k) ? ' ' : '+') : null, /^while/.test(k) ? h('span', { class: 'muted small' }, k) : h('kbd', {}, k)]);
  $('shortcuts').replaceChildren(
    h('p', { class: 'muted small' }, 'Hold the first key(s) and tap the last. Shortcuts marked ', h('span', { class: 'risk erase' }, 'erases'), ' remove settings; ', h('span', { class: 'risk careful' }, 'careful'), ' ones change how the keyboard behaves until you undo them.'),
    ...shortcutRows().flatMap(([group, items]) => [
      h('h3', {}, group),
      h('table', { class: 'shortcut-table' }, h('tbody', {}, items.map(([keys, what, risk, note]) => h('tr', {},
        h('td', {}, kbds(keys)),
        h('td', {}, what, risk ? h('span', { class: `risk ${risk}` }, risk === 'erase' ? 'erases' : 'careful') : null, note ? h('div', { class: 'muted small' }, note) : null))))),
    ]),
    h('div', { class: 'row' }, h('button', { onclick: printShortcuts }, 'Print…')));
}

function printShortcuts() {
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const body = shortcutRows().map(([group, items]) => `<h2>${esc(group)}</h2><table>${items.map(([keys, what, risk, note]) =>
    `<tr><td class="k">${keys.map((k) => (/^while/.test(k) ? `<i>${esc(k)}</i>` : `<kbd>${esc(k)}</kbd>`)).join(' + ').replace(/ \+ <i>/g, ' <i>')}</td><td>${esc(what)}${risk ? ` <b>${risk === 'erase' ? '(erases)' : '(careful)'}</b>` : ''}${note ? `<br><small>${esc(note)}</small>` : ''}</td></tr>`).join('')}</table>`).join('');
  const frame = h('iframe', { style: { position: 'fixed', width: '0', height: '0', border: '0', right: '0', bottom: '0' } });
  document.body.append(frame);
  const d = frame.contentDocument;
  d.open();
  d.write(`<!DOCTYPE html><title>Advantage2 shortcuts</title><style>
    body{font:10.5pt/1.35 system-ui,sans-serif;margin:0.5in;color:#000} h1{font-size:15pt;margin:0 0 4pt} h2{font-size:11pt;margin:12pt 0 3pt;text-transform:uppercase;letter-spacing:.04em}
    table{border-collapse:collapse;width:100%} td{border-bottom:1px solid #bbb;padding:3pt 6pt 3pt 0;vertical-align:top} td.k{white-space:nowrap;width:1%}
    kbd{border:1px solid #777;border-bottom-width:2px;border-radius:3px;padding:0 4px;font:9.5pt ui-monospace,Menlo,monospace} small{color:#444} p{color:#444;font-size:9pt}
    </style><h1>Kinesis Advantage2 shortcuts</h1><p>From Kinesis's Advantage2 manual. Hold the first key(s), tap the last.</p>${body}`);
  d.close();
  setTimeout(() => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); }, 250);
}

// ---------------------------------------------------------------------------
// Backups kept in this browser (backups.js)

function restoreBackup(b) {
  const files = Object.entries(b.files).filter(([n]) => isLayoutFile(n) || n === 'state.txt');
  const when = new Date(b.time).toLocaleString();
  if (!S.source) {
    const src = new Source('files', `Backup from ${when}`);
    for (const [n, t] of Object.entries(b.files)) src.files.set(n, t);
    load(() => src);
    toast('Opened the backup. Open the keyboard drive to put it back, or Save to download the files.', 'ok', 8000);
    return;
  }
  const missing = files.filter(([n]) => hotkeyOf(n) && !S.docs[n]).map(([n]) => n);
  if (!confirm(`Put the files from ${when} into the editor? They show as unsaved changes; nothing reaches the keyboard until you save.${missing.length ? `\n\n${missing.join(', ')} isn't on the keyboard now and will be skipped: hotkey layout files should be made on the keyboard (Progrm + F2), then you can restore into them.` : ''}`)) return;
  let n = 0;
  for (const [name, text] of files) {
    if (missing.includes(name)) continue;
    const changed = text !== (S.originals[name] ?? '');
    if (name === 'state.txt') { S.state = new StateDoc(text); S.state.changed = changed; } else { S.docs[name] = new LayoutDoc(text, layoutOf(name)); S.docs[name].changed = changed; }
    n += changed ? 1 : 0;
  }
  renderAll();
  toast(n ? `Restored ${n} file(s) into the editor. Click Save to put them on the keyboard.` : 'The backup is the same as what is open now.', 'ok', 8000);
}

function renderBackups() {
  const list = listBackups();
  $('backups-summary').replaceChildren('Backups in this browser', list.length ? h('span', { class: 'muted small' }, ` (${list.length})`) : '');
  $('backups').replaceChildren(
    h('p', { class: 'muted small' }, 'The editor keeps a copy of the keyboard\'s files in this browser each time it opens the drive and before every save, so a reset or a bad edit can be undone. Only on this computer and browser; nothing is uploaded.'),
    list.length
      ? h('ul', { class: 'backup-list' }, list.map((b) => h('li', {},
        h('div', {}, h('b', {}, new Date(b.time).toLocaleString()), h('div', { class: 'muted small' }, `${b.reason}${b.source ? ` · ${b.source}` : ''} · ${Object.keys(b.files).join(', ')}`)),
        h('div', { class: 'row' },
          h('button', { class: 'small-btn', onclick: () => restoreBackup(b) }, S.source ? 'Restore…' : 'Open'),
          h('button', { class: 'small-btn', onclick: () => { const stamp = new Date(b.time).toISOString().slice(0, 16).replace(/[:T]/g, '-'); for (const [n, t] of Object.entries(b.files)) download(`adv2-backup-${stamp}-${n}`, t); } }, 'Download'),
          h('button', { class: 'small-btn', onclick: () => { if (confirm('Delete this backup from the browser?')) { deleteBackup(b.key); renderBackups(); } } }, 'Delete')))))
      : h('p', { class: 'muted' }, 'No backups yet. One is made when you open the keyboard drive.'));
}

// ---------------------------------------------------------------------------
// Key tester: press keys on the keyboard and see what the computer receives,
// lit up on the keyboard picture where the open layout puts that action.

const norm = (t) => String(t || '').toLowerCase().replace(/^kpenter[12]$/, 'kpenter');

/** Positions on a layer whose action (remap, tap/hold, or default) is this token. */
function positionsSending(token, layer) {
  const d = doc();
  const layout = layoutOf(S.file);
  const out = [];
  for (let i = 0; i < 89; i++) {
    if (LOCKED_POSITIONS.has(i)) continue;
    const b = d.keyState(layer, i).binding;
    const acts = b?.kind === 'remap' ? [b.action] : b?.kind === 'taphold' ? [b.tap, b.hold] : [LAYOUTS[layout][layer][i]];
    if (acts.some((a) => norm(a) === token || norm(findKey(a)?.t) === token)) out.push(i);
  }
  return out;
}

function testerKey(e, down) {
  if (!S.tester || $('editor').hidden) return;
  if (document.querySelector('.listening') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (!(e.metaKey || e.ctrlKey) || MODIFIER_TOKENS.has(tokenFromEvent(e) || '')) e.preventDefault();
  const t = norm(tokenFromEvent(e));
  if (!down) {
    document.querySelectorAll('#board .key.hit').forEach((el) => el.classList.remove('hit'));
    return;
  }
  if (e.repeat) return;
  let layer = S.layer;
  let at = t ? positionsSending(t, layer) : [];
  if (t && !at.length) {
    const other = layer === 'top' ? 'kp' : 'top';
    if (positionsSending(t, other).length) layer = other;
  }
  at = t && layer === S.layer ? at : [];
  for (const i of at) document.querySelector(`#board [data-i="${i}"]`)?.classList.add('hit');
  const name = t ? L(t) : e.key;
  const where = !t ? 'This key has no Advantage2 key name.'
    : at.length ? `On this layout: ${at.map((i) => L(LAYOUTS[layoutOf(S.file)][S.layer][i])).join(', ')}${at.length === 1 ? '' : ' (any of these)'}.`
      : layer !== S.layer ? `That's on the ${layer === 'kp' ? 'keypad' : 'top'} layer here; switch the Layer above to see it.`
        : 'No single key in this layout sends this. It may come from a macro, or the keyboard is still using older settings.';
  S.testerLog = [`${name}`, ...(S.testerLog || [])].slice(0, 12);
  paintTester(`${name}${e.code && e.code !== name ? ` (${e.code})` : ''}`, where);
}

function paintTester(last, where) {
  const box = $('tester');
  box.replaceChildren(...[
    h('div', {}, h('span', { class: 'last' }, last || 'Press a key on the keyboard…'), ' ', h('span', { class: 'muted' }, where || '')),
    S.testerLog?.length > 1 ? h('div', { class: 'muted small' }, `Earlier: ${S.testerLog.slice(1).join(' · ')}`) : null,
    h('div', { class: 'muted small' }, `Shows what the computer receives, and which key in the open layout (${fileLabel(S.file)}) does that. If a key still does its old job, the keyboard hasn't read your saved files: eject the drive and press Progrm + F1. Media keys don't work while the v-Drive is open, and ${OS === 'mac' ? 'macOS' : 'the system'} keeps some shortcuts for itself.`),
  ].filter(Boolean));
}

function renderTester() {
  $('btn-tester').setAttribute('aria-pressed', String(!!S.tester));
  $('btn-tester').textContent = S.tester ? '■ Stop testing' : '⌨ Test keys';
  $('tester').hidden = !S.tester;
  if (S.tester) { S.testerLog = []; paintTester(); }
}

function renderAll() {
  S.findings = S.source ? checkAll(S.docs, S.state, S.version, { mac: S.mac }) : [];
  renderToolbar();
  renderBoard();
  renderPanel();
  renderChecks();
  renderFirmware();
  renderLabels();
  renderSettings();
  renderProblems();
  renderPreview();
  renderAfterSave();
  renderHelp();
}

/** The help area, which works with or without the keyboard open. */
function renderHelp() {
  renderSetup();
  renderReport(); // keeps what was pasted (S.reportText), and compares it with the files now open
  renderTrouble();
  if (!$('shortcuts').childElementCount) renderShortcuts();
  renderBackups();
}

// ---------------------------------------------------------------------------
// Start

// The drive picked last time. A browser never lets a page find a drive by
// itself, so the first pick is the user's; after that the editor reopens it:
// with no prompt at all when Chrome has "Allow on every visit" for the page
// (and as soon as the v-Drive is turned on), otherwise with one click and the
// browser's small "Allow editing?" prompt instead of the folder picker.
let remembered = null;
let watchTimer = null;
// An app window (the editor installed as an app) has no address bar, and
// Chrome's "Allow editing?" prompt lives there, so the prompt may never appear
// and the request waits forever. There, reopen with the folder picker started
// in the drive instead.
const inAppWindow = matchMedia('(display-mode: standalone)').matches;

function stopWatchingDrive() {
  clearInterval(watchTimer);
  watchTimer = null;
}

/** Keep trying the remembered drive until it is plugged in and opens. */
function watchDrive() {
  if (watchTimer || !remembered) return;
  const attempt = async () => {
    if (!remembered || !$('editor').hidden) return stopWatchingDrive();
    try {
      const src = await reopenDrive(remembered);
      if (!$('editor').hidden) return;
      await load(() => src);
    } catch (err) {
      if (err?.name === 'NotConnectedError') {
        $('drive-status').textContent = `Waiting for “${remembered.name}”: it opens by itself when you turn on the v-Drive with Progrm + F1.`;
      } else {
        stopWatchingDrive();
        $('drive-status').textContent = '';
      }
    }
  };
  watchTimer = setInterval(attempt, 2000);
  attempt();
}

async function refreshRemembered() {
  remembered = await rememberedDrive();
  $('btn-drive').textContent = remembered ? `Open ${remembered.name}${inAppWindow ? '…' : ''}` : 'Open keyboard drive…';
  $('drive-remembered').hidden = !remembered;
  if (remembered && $('editor').hidden && (await drivePermission(remembered)) === 'granted') watchDrive();
}

// Only one open at a time: Chrome refuses a folder picker while its prompt
// from the last click is still waiting for an answer.
let opening = false;

async function openOnce(getSource) {
  if (opening) {
    $('drive-status').textContent = 'Still waiting for your answer to Chrome. If you can\'t see its prompt, reload the page (⌘R / Ctrl+R) and try again.';
    return;
  }
  opening = true;
  try {
    await load(getSource);
  } finally {
    opening = false;
    await refreshRemembered();
  }
}

function askingChrome(asking) {
  $('drive-status').textContent = asking
    ? `Chrome is asking whether this page may edit “${remembered?.name}”. Answer its prompt near the top of the window. If you can't see it, reload the page (⌘R / Ctrl+R) and try again.`
    : '';
}

async function openRememberedOrPick() {
  if (remembered && inAppWindow) {
    // Straight to the picker, opened on the drive (one click on Open), with
    // nothing before it: the picker must come directly from the click.
    return openDrive(remembered);
  }
  if (remembered) {
    try {
      return await reopenDrive(remembered, { ask: true, onAsk: askingChrome });
    } catch (err) {
      if (err?.name === 'NotConnectedError') {
        // Allowed but not plugged in: open it the moment it appears.
        if ((await drivePermission(remembered)) === 'granted') setTimeout(watchDrive, 0);
        throw err;
      }
      if (err?.name === 'NotAllowedError') throw err;
      // Anything else (the stored handle went stale): pick it again.
    }
  }
  return openDrive(remembered || undefined);
}

function init() {
  const direct = canWriteDirectly();
  const btnDrive = $('btn-drive');
  if (direct) {
    btnDrive.addEventListener('click', () => openOnce(openRememberedOrPick));
    $('btn-other-drive').addEventListener('click', () => openOnce(() => openDrive()));
    $('btn-forget-drive').addEventListener('click', async () => {
      stopWatchingDrive();
      await forgetDrive();
      $('drive-status').textContent = '';
      $('connect-error').textContent = '';
      refreshRemembered();
    });
    $('browser-note').textContent = 'Your browser can save straight to the keyboard.';
    refreshRemembered();
  } else {
    btnDrive.hidden = true;
    $('lbl-files').classList.add('primary');
    $('browser-note').innerHTML =
      'This browser can\'t write to the keyboard directly, so: open <code>qwerty.txt</code>, <code>dvorak.txt</code> and <code>state.txt</code> from the drive\'s <code>active</code> folder, edit, then copy the downloaded files back. For one-click saving use Chrome, Edge, Brave or Arc.';
  }
  $('input-files').addEventListener('change', (e) => load(() => openFiles(e.target.files)));
  $('btn-tester').addEventListener('click', () => { S.tester = !S.tester; renderTester(); });
  $('btn-thumb').addEventListener('click', () => {
    S.showThumb = !S.showThumb;
    $('btn-thumb').setAttribute('aria-pressed', String(S.showThumb));
    renderBoard();
    if (S.showThumb) toast('Outlined: the keys Progrm + F5, F6 and F7 rewrite in this layout (thumb Ctrl, Alt, Win/Cmd, Ctrl, plus Scroll Lock or keypad =).', 'info', 7000);
  });
  window.addEventListener('keydown', (e) => testerKey(e, true), true);
  window.addEventListener('keyup', (e) => testerKey(e, false), true);
  renderHelp();
  $('btn-demo').addEventListener('click', () => load(() => openDemo()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.sel != null && !document.querySelector('.listening')) {
      S.sel = null;
      S.macroDraft = null;
      renderAll();
    }
  });
}

init();
