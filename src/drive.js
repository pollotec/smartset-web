// Access to the keyboard's v-Drive.
//
// Chrome, Edge, Opera, Brave and Arc support the File System Access API, so
// the app can read and write the files on the drive directly. Safari and
// Firefox cannot write to a folder from a web page, so there the user opens
// the files and the app downloads the edited copies to put back on the drive.

export const LAYOUT_FILES = ['qwerty.txt', 'dvorak.txt'];
const KNOWN = [...LAYOUT_FILES, 'state.txt', 'version.txt'];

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
  async write(name, text) {
    const handle = await this.dir.getFileHandle(name, { create: true });
    const w = await handle.createWritable();
    await w.write(new Blob([text], { type: 'text/plain' }));
    await w.close();
    this.files.set(name, text);
  }
}

/**
 * Ask the user to pick the v-Drive (or its "active" folder) and read the
 * layout and settings files from it.
 */
export async function openDrive() {
  const root = await window.showDirectoryPicker({ id: 'adv2-vdrive', mode: 'readwrite' });
  let active = root;
  if (root.name.toLowerCase() !== 'active') {
    try {
      active = await root.getDirectoryHandle('active');
    } catch {
      throw new Error(
        `“${root.name}” has no “active” folder. Pick the keyboard's drive (usually named ADVANTAGE2 or KINESIS KB) after turning on the v-Drive with Progrm + F1.`,
      );
    }
  }
  const src = new DriveSource(active, root.name, active === root ? null : root);
  for (const name of KNOWN) {
    try {
      const f = await (await active.getFileHandle(name)).getFile();
      src.files.set(name, await f.text());
    } catch {
      /* missing file is fine */
    }
  }
  if (!LAYOUT_FILES.some((n) => src.files.has(n)) && !src.files.has('state.txt')) {
    throw new Error(`No Advantage2 files found in “${root.name}/active”.`);
  }
  return src;
}

/** Read files the user chose with an <input type=file>. */
export async function openFiles(fileList) {
  const src = new Source('files', 'Opened files');
  for (const f of fileList) {
    const name = f.name.toLowerCase();
    if (KNOWN.includes(name)) src.files.set(name, await f.text());
  }
  if (!src.files.size) throw new Error('Choose qwerty.txt, dvorak.txt and/or state.txt from the “active” folder on the keyboard.');
  return src;
}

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
  for (const name of KNOWN) {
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
