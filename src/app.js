import {
  KEYS, findKey, labelFor, LAYOUTS, GEOMETRY, BOARD_SIZE, LOCKED_POSITIONS, NO_MACRO_POSITIONS,
  positionToken, MODIFIER_TOKENS,
} from './keys.js';
import {
  LayoutDoc, DEFAULT_TAP_HOLD_DELAY, MAX_MACROS_PER_KEY, MAX_MACRO_KEYSTROKES, countKeystrokes, textToSteps,
} from './layout-file.js';
import { StateDoc, SETTINGS, parseVersion } from './state-file.js';
import { canWriteDirectly, openDrive, openFiles, openDemo, download, LAYOUT_FILES, rememberedDrive, forgetDrive, reopenDrive, drivePermission } from './drive.js';
import { PRESETS, applyPreset } from './presets.js';
import { ICONS, TOKEN_ICONS, iconSvg } from './icons.js';
import { STRIP_POSITIONS, DEFAULT_STRIP, PAGES, pageSvg, stripSize } from './label-strip.js';
import {
  checkFirmware, featuresNeedingUpdate, checkFirmwareFile, FIRMWARE_PAGE, LATEST_CHECKED, FEATURE_MIN, compareVersions,
} from './firmware.js';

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

const isMacPlatform = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform || '');

const S = {
  source: null,
  /** @type {Record<string, LayoutDoc>} */
  docs: {},
  originals: {}, // name -> text as loaded, for revert and backup
  state: null, // StateDoc
  version: null,
  file: 'qwerty.txt',
  layer: 'top',
  sel: null, // selected position index
  tab: 'remap',
  mac: isMacPlatform,
  macroDraft: null, // {entry, triggers, speed, steps}
};

const layoutOf = (name) => (name.startsWith('dvorak') ? 'dvorak' : 'qwerty');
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
  for (const name of LAYOUT_FILES) {
    // A missing layout file starts empty; it is only written if you change it.
    S.docs[name] = new LayoutDoc(src.files.get(name) ?? '', layoutOf(name));
  }
  S.state = src.files.has('state.txt') ? new StateDoc(src.files.get('state.txt')) : null;
  S.version = parseVersion(src.files.get('version.txt') || '');
  const startup = S.state?.get('startup_file')?.toLowerCase();
  S.file = LAYOUT_FILES.includes(startup) ? startup : 'qwerty.txt';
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
  tb.replaceChildren(
    seg([['qwerty.txt', 'QWERTY'], ['dvorak.txt', 'Dvorak']], S.file, (v) => { S.file = v; S.sel = null; renderAll(); }, 'Layout file'),
    seg([['top', 'Top layer'], ['kp', 'Keypad layer']], S.layer, (v) => { S.layer = v; renderAll(); }, 'Layer'),
    seg([[false, 'Windows'], [true, 'Mac']], S.mac, (v) => { S.mac = v; renderAll(); }, 'Key names'),
    h('span', { class: 'spacer' }),
    h('span', { class: `src ${src.kind}` }, src.kind === 'drive' ? `● ${src.name}` : src.kind === 'demo' ? 'Demo' : 'Opened files'),
    h('button', { onclick: backup, title: 'Download the files as they were when loaded' }, 'Backup'),
    h('button', { onclick: revert, disabled: !dirty }, 'Revert'),
    h('button', { class: 'primary', onclick: save, disabled: !dirty }, dirty ? saveLabel : 'No changes'),
  );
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
  for (const name of LAYOUT_FILES) S.docs[name] = new LayoutDoc(S.originals[name] ?? '', layoutOf(name));
  S.state = S.originals['state.txt'] != null ? new StateDoc(S.originals['state.txt']) : null;
  S.macroDraft = null;
  renderAll();
}

async function save() {
  const out = [];
  for (const name of LAYOUT_FILES) if (S.docs[name].changed) out.push([name, S.docs[name].toText()]);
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
    const key = `adv2-backup-${Date.now()}`;
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(out.map(([n]) => [n, S.originals[n] ?? '']))));
    // Keep the 10 most recent.
    const old = Object.keys(localStorage).filter((k) => /^adv2-backup-\d+$/.test(k)).sort((a, b) => b.slice(12) - a.slice(12));
    for (const k of old.slice(10)) localStorage.removeItem(k);
  } catch { /* storage full or disabled: the Backup button still works */ }
  try {
    for (const [n, t] of out) await src.write(n, t);
  } catch (err) {
    toast(`Couldn't save: ${err.message}. Is the v-Drive still open?`, 'error', 10000);
    return;
  }
  markSaved(out);
  toast('Saved. Turn the v-Drive off with Progrm + F1 so the keyboard loads the changes.', 'ok', 10000);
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

function presetName(i, st) {
  for (const p of presetsInOrder()) {
    if (p.layer !== S.layer) continue;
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
  const fileName = S.file === 'qwerty.txt' ? 'QWERTY' : 'Dvorak';
  const layout = layoutOf(S.file);
  const applied = S.layer === p.layer && p.keys.every((k) => presetName(k.pos, d.keyState(p.layer, k.pos)) != null);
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
    p.replaceChildren(
      h('h2', {}, S.file === 'qwerty.txt' ? 'QWERTY layout' : 'Dvorak layout'),
      h('p', {}, `${counts.remap} remapped key(s), ${counts.taphold} tap-and-hold key(s), ${counts.macro} macro(s).`),
      h('p', { class: 'muted' }, 'Click a key on the keyboard to remap it, make it a tap-and-hold key, or give it macros.'),
      h('p', { class: 'muted' }, 'The ', h('b', {}, 'Keypad layer'), ' is what the keys do while the keyboard\'s Keypad key is on.'),
      fwInfo().status === 'update'
        ? h('p', { class: 'warn' }, `Firmware ${installedVersion()} is installed; ${fwInfo().latest.version} is available. `, h('a', { href: '#firmware-box', onclick: openFirmwareBox }, 'Update…'))
        : S.version?.firmware ? h('p', { class: 'muted small' }, `Firmware ${S.version.firmware}`) : '',
      h('h3', {}, 'Presets'),
      ...PRESETS.filter((x) => x.platform === platform()).map((x) => presetCard(x, d)),
      h('p', { class: 'small' }, h('a', { href: '#labels-box', onclick: (e) => { e.preventDefault(); const b = $('labels-box'); b.open = true; b.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 'Print a label strip for the function keys…')),
      h('p', { class: 'muted small' }, S.mac ? 'Using Windows? Switch Key names to Windows above for the Windows preset.' : 'Using a Mac? Switch Key names to Mac above for the Mac preset.'),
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
        }, `Reset ${S.file === 'qwerty.txt' ? 'QWERTY' : 'Dvorak'} to factory layout`)),
    );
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
    tabBar,
    body,
  ].filter(Boolean));
}

function remapTab(i, def, st) {
  const b = st.binding;
  const status = b?.kind === 'remap'
    ? h('p', {}, 'Now types ', h('b', {}, L(b.action)), '.')
    : b?.kind === 'taphold'
      ? h('p', {}, 'Currently a tap-and-hold key. Choosing a key below replaces that.')
      : h('p', { class: 'muted' }, 'Not remapped: types ', h('b', {}, L(def)), '.');
  return h('div', { class: 'tabbody' },
    status,
    b ? h('button', { onclick: () => { doc().clearBinding(S.layer, i); renderAll(); } }, `Reset to ${L(def)}`) : null,
    h('h3', {}, 'Make this key type:'),
    picker({
      current: b?.kind === 'remap' ? b.action : null,
      onPick: (t) => {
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
      }, s.options.map((o) => h('option', { value: o, selected: (v || '').toLowerCase() === o }, o)));
    }
    return h('label', { class: 'setting' }, h('span', {}, s.label, s.help ? h('small', {}, s.help) : null), input);
  });
  box.replaceChildren(...[
    locked ? h('p', { class: 'warn' }, 'This keyboard has 2MB firmware. The official app only allows changing these settings on 4MB firmware, so they are read-only here.') : null,
    ...rows,
    S.state.get('thumb_mode') ? h('p', { class: 'muted small' }, `Thumb key mode: ${S.state.get('thumb_mode')} (set on the keyboard itself).`) : null,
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
  for (const name of LAYOUT_FILES) {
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

function renderAll() {
  renderToolbar();
  renderBoard();
  renderPanel();
  renderFirmware();
  renderLabels();
  renderSettings();
  renderProblems();
  renderPreview();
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
// The Mac app's Chrome app window has no address bar, and Chrome's "Allow
// editing?" prompt lives there, so the prompt never appears and the request
// waits forever. There, reopen with the folder picker started in the drive.
const inAppWindow = new URLSearchParams(location.search).has('mac-app') || matchMedia('(display-mode: standalone)').matches;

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
  // The Mac app opens the editor in its own Chrome window with ?mac-app: fill
  // the screen. (A page can't go full screen without a click; browser tabs
  // ignore resizing, so this only affects that window.)
  if (new URLSearchParams(location.search).has('mac-app')) {
    try {
      window.moveTo(screen.availLeft ?? 0, screen.availTop ?? 0);
      window.resizeTo(screen.availWidth, screen.availHeight);
    } catch {
      /* not allowed: leave the window as it is */
    }
  }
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
