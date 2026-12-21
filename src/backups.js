// Copies of the keyboard's files kept in this browser (localStorage), so a
// hard reset or a bad edit is never a loss. A copy is taken when files are
// opened from the drive and before every save; identical copies aren't
// repeated. Older editor versions stored {name: text}; that still reads.

const PREFIX = 'adv2-backup-';
export const MAX_BACKUPS = 15;

/** @typedef {{key:string, time:number, reason:string, source:string, files:Record<string,string>}} Backup */

/** @param {Storage} store @returns {Backup[]} newest first */
export function listBackups(store = globalThis.localStorage) {
  if (!store) return [];
  const out = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    const m = key && new RegExp(`^${PREFIX}(\\d+)$`).exec(key);
    if (!m) continue;
    try {
      const v = JSON.parse(store.getItem(key));
      const files = v && typeof v.files === 'object' ? v.files : v;
      if (!files || typeof files !== 'object') continue;
      out.push({ key, time: Number(m[1]), reason: v.reason || 'Before saving', source: v.source || '', files });
    } catch { /* not ours or damaged: skip */ }
  }
  return out.sort((a, b) => b.time - a.time);
}

const same = (a, b) => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.join() === kb.join() && ka.every((k) => a[k] === b[k]);
};

/**
 * Keep a copy of these files. Skips it when the newest copy has the same
 * contents. Keeps the newest MAX_BACKUPS. Returns the new backup, or null.
 * @param {Record<string,string>} files
 */
export function addBackup(files, { reason = 'Before saving', source = '', now = Date.now(), store = globalThis.localStorage } = {}) {
  if (!store || !Object.keys(files).length) return null;
  const list = listBackups(store);
  if (list[0] && same(list[0].files, files)) return null;
  let time = now;
  while (store.getItem(PREFIX + time) != null) time++;
  const b = { key: PREFIX + time, time, reason, source, files };
  try {
    store.setItem(b.key, JSON.stringify({ reason, source, files }));
  } catch {
    // Storage full: drop the oldest and try once more.
    const oldest = list.at(-1);
    if (!oldest) return null;
    store.removeItem(oldest.key);
    try { store.setItem(b.key, JSON.stringify({ reason, source, files })); } catch { return null; }
  }
  for (const old of [b, ...list].slice(MAX_BACKUPS)) store.removeItem(old.key);
  return b;
}

export function deleteBackup(key, store = globalThis.localStorage) {
  if (key.startsWith(PREFIX)) store?.removeItem(key);
}
