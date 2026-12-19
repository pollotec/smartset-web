// Advantage2 firmware: what is installed, what is current, and which layout
// features need which version.
//
// Sources (Kinesis):
//  - https://kinesis-ergo.com/support/advantage2/#firmware-updates
//  - "Instructions for Performing a Firmware Update on the Advantage2" (Feb 2, 2021)
//  - "Advantage2 Firmware Updates" release notes (Sep 17, 2020)
// A web page cannot ask Kinesis's site for the newest version (the site does
// not allow it), so the latest release is recorded here and dated.

export const FIRMWARE_PAGE = 'https://kinesis-ergo.com/support/advantage2/#firmware-updates';
export const LATEST_CHECKED = '2026-12-19';

/** Latest release per region. Only US downloads are listed on Kinesis's page. */
export const LATEST = {
  us: {
    version: '1.0.521',
    released: '2020-07-01',
    notes: 'Adds the [insert] token.',
    download: {
      '4MB': 'https://kinesis-ergo.com/download/advantage2-4mb-us-firmware-version-1-0-521-update/',
      '2MB': 'https://kinesis-ergo.com/download/advantage2-2mb-us-firmware-version-1-0-521-update/',
    },
  },
};

/** Layout features and the firmware they need (from the release notes). */
export const FEATURE_MIN = {
  taphold: { version: '1.0.516', label: 'Tap-and-hold keys' },
  hyper: { version: '1.0.516', label: 'Hyper / Meh keys' },
  insert: { version: '1.0.521', label: 'Remapping to Insert' },
  mouse: { version: '1.0.408', label: 'Mouse clicks' },
  null: { version: '1.0.168', label: 'Disabled keys (null)' },
};

/**
 * Parse version.txt's "Firmware version" value, e.g.
 * "1.0.516.us (4MB), 10/18/2017" -> {version:'1.0.516', region:'us', size:'4MB', date:'10/18/2017'}.
 */
export function parseFirmware(text) {
  const s = String(text || '');
  const v = /(\d+)\.(\d+)\.(\d+)/.exec(s);
  if (!v) return null;
  const region = /\d+\.\d+\.\d+[._]?(?:\d\s*mb[._])?([a-z]{2,3})\b/i.exec(s)?.[1]?.toLowerCase() || null;
  const size = /([24])\s*mb/i.exec(s)?.[1];
  const date = /(\d{1,2}\/\d{1,2}\/\d{4})/.exec(s)?.[1] || null;
  return { version: `${v[1]}.${v[2]}.${v[3]}`, region, size: size ? `${size}MB` : null, date };
}

export function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/**
 * Compare installed firmware with the latest known release.
 * status: 'current' | 'update' | 'newer' | 'unknown-region' | 'unknown'
 */
export function checkFirmware(versionTxtFirmware) {
  const fw = parseFirmware(versionTxtFirmware);
  if (!fw) return { status: 'unknown', fw: null };
  const latest = LATEST[fw.region];
  if (!latest) return { status: 'unknown-region', fw };
  const c = compareVersions(fw.version, latest.version);
  const status = c < 0 ? 'update' : c > 0 ? 'newer' : 'current';
  return { status, fw, latest, download: fw.size ? latest.download[fw.size] : null };
}

/**
 * Which features used in these layout docs need a newer firmware than installed.
 * @param {Record<string, import('./layout-file.js').LayoutDoc>} docs
 */
export function featuresNeedingUpdate(docs, installedVersion) {
  const used = new Map(); // feature -> Set of file names
  const note = (f, file) => (used.get(f) || used.set(f, new Set()).get(f)).add(file);
  const tokenFeature = (t) => {
    const x = String(t).replace(/^[-+]/, '').toLowerCase();
    if (x === 'hyper' || x === 'meh') return 'hyper';
    if (x === 'insert') return 'insert';
    if (x === 'lmouse' || x === 'rmouse' || x === 'mmouse') return 'mouse';
    if (x === 'null') return 'null';
    return null;
  };
  for (const [file, doc] of Object.entries(docs)) {
    for (const e of doc.entries) {
      const tokens = e.kind === 'remap' ? [e.action] : e.kind === 'taphold' ? [e.tap, e.hold] : e.kind === 'macro' ? e.steps : [];
      if (e.kind === 'taphold') note('taphold', file);
      for (const t of tokens) {
        const f = tokenFeature(t);
        if (f) note(f, file);
      }
    }
  }
  const out = [];
  for (const [f, files] of used) {
    const req = FEATURE_MIN[f];
    if (!installedVersion || compareVersions(installedVersion, req.version) < 0) {
      out.push({ feature: f, label: req.label, needs: req.version, files: [...files] });
    }
  }
  return out;
}

/**
 * Sanity checks on a firmware file the user picked, before it is copied.
 * Returns {errors, warnings}. Errors block the copy.
 */
export function checkFirmwareFile(file, fw) {
  const errors = [];
  const warnings = [];
  const name = file.name.toLowerCase();
  if (name.endsWith('.zip')) errors.push('This is the .zip download. Unzip it first (the password is the 5-digit model number on the underside of the keyboard), then choose the .upd file inside.');
  else if (!name.endsWith('.upd')) errors.push('Firmware files end in .upd.');
  if (file.size === 0) errors.push('The file is empty.');
  else if (file.size > 2 * 1024 * 1024) errors.push('The file is too large to be Advantage2 firmware.');
  const size = /([24])\s*mb/i.exec(name)?.[1];
  if (fw?.size && size && `${size}MB` !== fw.size) {
    errors.push(`This file is for ${size}MB keyboards, but yours is ${fw.size}. The keyboard only accepts firmware for its own size.`);
  } else if (fw?.size && !size) {
    warnings.push(`The file name doesn't say 2MB or 4MB. Make sure you downloaded the ${fw.size} version.`);
  }
  const v = /(\d+)\.(\d+)\.(\d+)/.exec(name);
  if (v && fw?.version) {
    const fileVersion = `${v[1]}.${v[2]}.${v[3]}`;
    const c = compareVersions(fileVersion, fw.version);
    if (c === 0) warnings.push(`This is the version already installed (${fw.version}).`);
    if (c < 0) warnings.push(`This file (${fileVersion}) is older than the installed firmware (${fw.version}).`);
  }
  return { errors, warnings };
}
