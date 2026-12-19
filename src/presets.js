// One-click setups that apply several key assignments at once.
//
// The layout file can remap a key to one other key, so actions that need a
// key combination (Cmd+Space…) are written as a macro on that key with no
// co-trigger keys: pressing the key alone plays the combination.
// On the Advantage2, "lwin" is the Windows key, which is Command on a Mac.

const combo = (mods, key) => [...mods.map((m) => `-${m}`), key, ...[...mods].reverse().map((m) => `+${m}`)];

/**
 * Function row like an Apple keyboard. Positions: 1–12 = F1–F12,
 * 13 = Print Screen, 14 = Scroll Lock, 15 = Pause.
 */
export const MAC_FUNCTION_KEYS = {
  id: 'mac-fkeys',
  platform: 'mac',
  title: 'Mac function keys',
  description: 'Makes F1–F12 work like the special keys on an Apple keyboard, and turns Print Screen, Scroll Lock and Pause into Cut, Copy and Paste.',
  layer: 'top',
  keys: [
    { pos: 1, icon: 'brightness-down', label: 'Brightness down', short: 'Bright −', remap: 'F14', note: 'macOS uses F14 for brightness down' },
    { pos: 2, icon: 'brightness-up', label: 'Brightness up', short: 'Bright +', remap: 'F15', note: 'macOS uses F15 for brightness up' },
    { pos: 3, icon: 'emoji', label: 'Emoji & symbols', short: 'Emoji', macro: combo(['lctrl', 'lwin'], 'space'), shortcut: '⌃⌘Space' },
    { pos: 4, icon: 'search', label: 'Spotlight search', short: 'Search', macro: combo(['lwin'], 'space'), shortcut: '⌘Space' },
    { pos: 5, icon: 'screenshot', label: 'Screenshot of an area', short: 'Screen shot', macro: combo(['lshift', 'lwin'], '4'), shortcut: '⇧⌘4' },
    { pos: 6, icon: 'mission-control', label: 'Mission Control', short: 'Mission Ctrl', macro: combo(['lctrl'], 'up'), shortcut: '⌃↑' },
    { pos: 7, icon: 'prev', label: 'Previous track', short: '⏮', remap: 'prev' },
    { pos: 8, icon: 'play-pause', label: 'Play / pause', short: '⏯', remap: 'play' },
    { pos: 9, icon: 'next', label: 'Next track', short: '⏭', remap: 'next' },
    { pos: 10, icon: 'mute', label: 'Mute', short: 'Mute', remap: 'mute' },
    { pos: 11, icon: 'volume-down', label: 'Volume down', short: 'Vol −', remap: 'vol-' },
    { pos: 12, icon: 'volume-up', label: 'Volume up', short: 'Vol +', remap: 'vol+' },
    { pos: 13, icon: 'cut', label: 'Cut', short: 'Cut', macro: combo(['lwin'], 'x'), shortcut: '⌘X' },
    { pos: 14, icon: 'copy', label: 'Copy', short: 'Copy', macro: combo(['lwin'], 'c'), shortcut: '⌘C' },
    { pos: 15, icon: 'paste', label: 'Paste', short: 'Paste', macro: combo(['lwin'], 'v'), shortcut: '⌘V' },
  ],
};

/**
 * The same idea for Windows 11, using shortcuts built into Windows.
 * Windows has no brightness keys, so F1 opens Quick Settings, which has the
 * brightness slider.
 */
export const WINDOWS_FUNCTION_KEYS = {
  id: 'windows-fkeys',
  platform: 'windows',
  title: 'Windows function keys',
  description: 'Makes F1–F12 open Windows 11 features and control media, like the special keys on a laptop, and turns Print Screen, Scroll Lock and Pause into Cut, Copy and Paste.',
  layer: 'top',
  keys: [
    { pos: 1, icon: 'quick-settings', label: 'Quick Settings (brightness, volume, Wi-Fi)', short: 'Quick Settings', macro: combo(['lwin'], 'a'), shortcut: 'Win+A' },
    { pos: 2, icon: 'notifications', label: 'Notifications & calendar', short: 'Notifi­cations', macro: combo(['lwin'], 'n'), shortcut: 'Win+N' },
    { pos: 3, icon: 'emoji', label: 'Emoji panel', short: 'Emoji', macro: combo(['lwin'], '.'), shortcut: 'Win+.' },
    { pos: 4, icon: 'search', label: 'Search', short: 'Search', macro: combo(['lwin'], 's'), shortcut: 'Win+S' },
    { pos: 5, icon: 'screenshot', label: 'Screenshot of an area (Snipping Tool)', short: 'Screen shot', macro: combo(['lwin', 'lshift'], 's'), shortcut: 'Win+Shift+S' },
    { pos: 6, icon: 'task-view', label: 'Task View', short: 'Task View', macro: combo(['lwin'], 'tab'), shortcut: 'Win+Tab' },
    { pos: 7, icon: 'prev', label: 'Previous track', short: '⏮', remap: 'prev' },
    { pos: 8, icon: 'play-pause', label: 'Play / pause', short: '⏯', remap: 'play' },
    { pos: 9, icon: 'next', label: 'Next track', short: '⏭', remap: 'next' },
    { pos: 10, icon: 'mute', label: 'Mute', short: 'Mute', remap: 'mute' },
    { pos: 11, icon: 'volume-down', label: 'Volume down', short: 'Vol −', remap: 'vol-' },
    { pos: 12, icon: 'volume-up', label: 'Volume up', short: 'Vol +', remap: 'vol+' },
    { pos: 13, icon: 'cut', label: 'Cut', short: 'Cut', macro: combo(['lctrl'], 'x'), shortcut: 'Ctrl+X' },
    { pos: 14, icon: 'copy', label: 'Copy', short: 'Copy', macro: combo(['lctrl'], 'c'), shortcut: 'Ctrl+C' },
    { pos: 15, icon: 'paste', label: 'Paste', short: 'Paste', macro: combo(['lctrl'], 'v'), shortcut: 'Ctrl+V' },
  ],
};

export const PRESETS = [MAC_FUNCTION_KEYS, WINDOWS_FUNCTION_KEYS];

/**
 * Apply a preset to a LayoutDoc. Replaces each key's remap/tap-and-hold and
 * its plain (no co-trigger) macro; macros that use co-trigger keys are kept.
 * Returns a list of problems (empty on success).
 */
export function applyPreset(doc, preset) {
  const problems = [];
  for (const k of preset.keys) {
    const plain = doc.keyState(preset.layer, k.pos).macros.find((m) => m.triggers.length === 0) || null;
    if (k.remap) {
      doc.setRemap(preset.layer, k.pos, k.remap);
      if (plain) doc.deleteEntry(plain);
    } else {
      doc.clearBinding(preset.layer, k.pos);
      const err = doc.saveMacro(preset.layer, k.pos, { triggers: [], speed: null, steps: k.macro }, plain);
      if (err) problems.push(`${k.label}: ${err}`);
    }
  }
  return problems;
}
