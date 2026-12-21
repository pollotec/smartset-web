// Access to the keyboard's v-Drive.
//
// Chrome, Edge, Opera, Brave and Arc support the File System Access API, so
// the app can read and write the files on the drive directly. Safari and
// Firefox cannot write to a folder from a web page, so there the user opens
// the files and the app downloads the edited copies to put back on the drive.

export const LAYOUT_FILES = ['qwerty.txt', 'dvorak.txt'];
const KNOWN = [...LAYOUT_FILES, 'state.txt', 'version.txt'];

// Hotkey layouts (manual section 7.6): extra layouts the keyboard creates with
// Progrm + F2 and loads with Progrm + the key in their name, e.g. q_qwerty.txt
// (Progrm + Q, QWERTY family) or 5_dvorak.txt (Progrm + 5, Dvorak family).
const HOTKEY_RE = /^([a-z0-9])_(qwerty|dvorak)\.txt$/i;

/** {key, family} for a hotkey layout file name, else null. */
export function hotkeyOf(name) {
  const m = HOTKEY_RE.exec(name);
  return m ? { key: m[1].toLowerCase(), family: m[2].toLowerCase() } : null;
}

/** Whether a file in "active" is something the editor reads. */
export const isKnownFile = (name) => KNOWN.includes(name) || !!hotkeyOf(name);
const isLayoutName = (name) => LAYOUT_FILES.includes(name) || !!hotkeyOf(name);

/** The layout files in a source: qwerty, dvorak, then hotkey layouts in key order. */
export function layoutNames(files) {
  const hot = [...files.keys()].filter(hotkeyOf).sort((a, b) => {
    const x = hotkeyOf(a); const y = hotkeyOf(b);
    return x.family.localeCompare(y.family) || x.key.localeCompare(y.key);
  });
  return [...LAYOUT_FILES, ...hot];
}

export const canWriteDirectly = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

/** A source of files: the real drive, a folder picked in a read-only browser, or the demo. */
export class Source {
  /** @param {string} kind @param {string} name */
  constructor(kind, name) {
    this.kind = kind; // 'drive' | 'files' | 'demo'
    this.name = name;
    /** @type {Map<string,string>} */
    this.files = new Map();
  }
  get writable() {
    return false;
  }
  async write(_name, _text) {
    throw new Error('read-only');
  }
}

class DriveSource extends Source {
  constructor(activeDir, rootName, rootDir = null) {
    super('drive', rootName);
    this.dir = activeDir;
    this.root = rootDir; // null when the user picked the "active" folder itself
  }
  get writable() {
    return true;
  }
  /** Firmware can be copied only when the whole drive (not just "active") was opened. */
  get canWriteFirmware() {
    return !!this.root;
  }
  /**
   * Copy a firmware file to firmware/update.upd, the name the keyboard looks
   * for, then read it back to confirm every byte arrived.
   */
  async writeFirmware(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fwDir = await this.root.getDirectoryHandle('firmware', { create: true });
    const handle = await fwDir.getFileHandle('update.upd', { create: true });
    const w = await handle.createWritable();
    await w.write(bytes);
    await w.close();
    const back = new Uint8Array(await (await handle.getFile()).arrayBuffer());
    if (back.length !== bytes.length || back.some((b, i) => b !== bytes[i])) {
      throw new Error('The file on the drive does not match the one you chose. Try again.');
    }
    return back.length;
  }
  /** Delete a hotkey layout file (the manual says to delete these by hand). */
  async remove(name) {
    if (!hotkeyOf(name)) throw new Error('Only hotkey layout files can be deleted here.');
    await this.dir.removeEntry(name);
    this.files.delete(name);
  }
  async write(name, text) {
    const handle = await this.dir.getFileHandle(name, { create: true });
    const w = await handle.createWritable();
    await w.write(new Blob([text], { type: 'text/plain' }));
    await w.close();
    this.files.set(name, text);
  }
}

/**
 * Ask the user to pick the v-Drive (or its "active" folder), read the layout
 * and settings files from it, and remember it so it can reopen without the picker.
 * @param {FileSystemDirectoryHandle} [startIn] folder the picker opens in
 */
export async function openDrive(startIn) {
  const opts = { id: 'adv2-vdrive', mode: 'readwrite' };
  if (startIn) opts.startIn = startIn;
  let root;
  try {
    root = await window.showDirectoryPicker(opts);
  } catch (err) {
    if (/already active/i.test(err?.message)) {
      throw new Error('Chrome is still waiting for an answer to its last prompt for this page. Answer it (it may be at the top of the window or behind it), or reload the page (⌘R / Ctrl+R) and try again.', { cause: err });
    }
    // No second try: a picker needs the click that asked for it, and Chrome
    // counts that click as used once the first one has been tried.
    throw err;
  }
  const src = await readDrive(root);
  await rememberDrive(root);
  return src;
}

/** Read the Advantage2 files from a drive (or its "active" folder). */
export async function readDrive(root) {
  let active = root;
  if (root.name.toLowerCase() !== 'active') {
    try {
      active = await root.getDirectoryHandle('active');
    } catch (err) {
      if (err?.name === 'NotFoundError' && (await isPresent(root))) {
        throw new Error(
          `“${root.name}” has no “active” folder. Pick the keyboard's drive (usually named ADVANTAGE2 or KINESIS KB) after turning on the v-Drive with Progrm + F1.`,
        );
      }
      throw notConnected(root, err);
    }
  }
  const src = new DriveSource(active, root.name, active === root ? null : root);
  const names = [...KNOWN];
  try {
    for await (const [name, handle] of active.entries()) {
      // Kept with the drive's own spelling, so saving writes the same file.
      if (handle.kind === 'file' && hotkeyOf(name)) names.push(name);
    }
  } catch { /* listing failed: the fixed names below still load */ }
  for (const name of names) {
    try {
      const f = await (await active.getFileHandle(name)).getFile();
      src.files.set(name, await f.text());
    } catch {
      /* missing file is fine */
    }
  }
  if (![...src.files.keys()].some(isLayoutName) && !src.files.has('state.txt')) {
    if (!(await isPresent(active))) throw notConnected(root);
    throw new Error(`No Advantage2 files found in “${root.name}/active”.`);
  }
  return src;
}

/** Whether a folder can still be read (a drive that was ejected can't). */
async function isPresent(dir) {
  try {
    for await (const _ of dir.keys()) break;
    return true;
  } catch {
    return false;
  }
}

function notConnected(root, cause) {
  const err = new Error(`“${root.name}” isn't connected. Turn on the v-Drive with Progrm + F1.`, { cause });
  err.name = 'NotConnectedError';
  return err;
}

// ---------------------------------------------------------------------------
// Remembering the drive between visits. A browser never lets a page find a
// drive by itself, but a folder the user picked once can be stored and reopened.

const DB = 'adv2-editor';
const STORE = 'handles';
const KEY = 'drive';

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const d = await db();
  try {
    return await new Promise((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req?.result);
      t.onerror = () => reject(t.error);
    });
  } finally {
    d.close();
  }
}

/** @param {FileSystemDirectoryHandle} handle */
export const rememberDrive = (handle) => tx('readwrite', (s) => s.put(handle, KEY)).catch(() => {});
export const forgetDrive = () => tx('readwrite', (s) => s.delete(KEY)).catch(() => {});
/** @returns {Promise<FileSystemDirectoryHandle|null>} */
export const rememberedDrive = () =>
  typeof indexedDB === 'undefined' ? Promise.resolve(null) : tx('readonly', (s) => s.get(KEY)).then((h) => h || null, () => null);

/**
 * The browser's permission for a remembered drive: 'granted' means it can be
 * opened with no prompt at all (Chrome's "Allow on every visit").
 */
export async function drivePermission(handle) {
  try {
    return await handle.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'prompt';
  }
}

/**
 * Open a remembered drive. With `ask` (only from a click) the browser may
 * show its small "Allow editing?" prompt; it never shows the folder picker.
 */
export async function reopenDrive(handle, { ask = false, onAsk } = {}) {
  let perm = await drivePermission(handle);
  if (perm === 'prompt' && ask) {
    onAsk?.(true);
    try {
      perm = await handle.requestPermission({ mode: 'readwrite' });
    } finally {
      onAsk?.(false);
    }
  }
  if (perm !== 'granted') {
    const err = new Error(`Allow this page to edit “${handle.name}” to open it.`);
    err.name = 'NotAllowedError';
    throw err;
  }
  return readDrive(handle);
}

/** Read files the user chose with an <input type=file>. */
export async function openFiles(fileList) {
  const src = new Source('files', 'Opened files');
  for (const f of fileList) {
    const name = f.name.toLowerCase();
    if (isKnownFile(name)) src.files.set(name, await f.text());
  }
  if (!src.files.size) throw new Error('Choose qwerty.txt, dvorak.txt, state.txt and any hotkey layouts (like q_qwerty.txt) from the “active” folder on the keyboard.');
  return src;
}

// The demo includes one hotkey layout, to show how they look.
const DEMO_HOTKEY_LAYOUTS = ['q_qwerty.txt'];

/** Load the bundled sample files. */
export async function openDemo(base = './samples/active/') {
  const src = new Source('demo', 'Demo files');
  // The single-file build carries the samples inline, since a page opened
  // from disk can't fetch files next to it.
  const embedded = globalThis.ADV2_SAMPLES;
  if (embedded) {
    for (const [name, text] of Object.entries(embedded)) src.files.set(name, text);
    return src;
  }
  for (const name of [...KNOWN, ...DEMO_HOTKEY_LAYOUTS]) {
    const r = await fetch(base + name);
    if (r.ok) src.files.set(name, await r.text());
  }
  return src;
}

/** Trigger a download of a text file. */
export function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
