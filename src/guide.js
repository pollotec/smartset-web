// Help taken from the Advantage2 User's Manual (June 2021 edition, firmware
// 1.0.521): the Progrm shortcuts, troubleshooting, reading a Status Report,
// and setup advice for the computer the editor is running on.

// ---------------------------------------------------------------------------
// Progrm shortcuts (manual sections 5–8). risk: 'erase' wipes settings,
// 'careful' changes how the keyboard behaves until undone.

export const SHORTCUTS = [
  { group: 'Everyday', items: [
    { keys: ['Progrm', 'Esc'], what: 'Status Report: types the keyboard\'s settings into the open document. Open a text editor first.' },
    { keys: ['Keypad'], what: 'Turn the keypad layer on or off (embedded number pad, media keys).' },
    { keys: ['Keypad', '7'], what: 'Num Lock (the 7 key on the keypad layer).' },
    { keys: ['Progrm', 'F8'], what: 'Key click sound on/off.' },
    { keys: ['Progrm', 'Shift', 'F8'], what: 'Tones for Caps Lock, Num Lock, Keypad and so on, on/off.' },
  ] },
  { group: 'Layouts and thumb keys', items: [
    { keys: ['Progrm', 'F3'], what: 'Load the QWERTY layout (qwerty.txt). Also reloads it after editing files.' },
    { keys: ['Progrm', 'F4'], what: 'Load the Dvorak layout (dvorak.txt).' },
    { keys: ['Progrm', 'a key'], what: 'Load the hotkey layout for that letter or number, e.g. Progrm + Q for q_qwerty.txt.' },
    { keys: ['Progrm', 'F5'], what: 'Mac thumb keys (Cmd, Option, Ctrl; Scroll Lock becomes Power).', risk: 'careful', note: 'Erases custom settings on the 10 thumb-mode keys in this layout.' },
    { keys: ['Progrm', 'F6'], what: 'PC thumb keys (right Alt instead of the Windows key).', risk: 'careful', note: 'Erases custom settings on the 10 thumb-mode keys in this layout.' },
    { keys: ['Progrm', 'F7'], what: 'Windows thumb keys (the factory setting).', risk: 'careful', note: 'Erases custom settings on the 10 thumb-mode keys in this layout.' },
  ] },
  { group: 'Programming on the keyboard', items: [
    { keys: ['Progrm', 'F10', '0–9'], what: 'Macro speed: 1 slowest, 9 fastest, 3 normal. 0 turns macros off.' },
    { keys: ['Progrm', 'F11'], what: 'Record a macro: press the trigger, type the macro, then tap Progrm.' },
    { keys: ['Progrm', 'F12'], what: 'Remap: press the key to copy, then the key to put it on. Tap Progrm to finish.' },
    { keys: ['Progrm', 'Shift', 'L'], what: 'Program Lock: turns all Progrm shortcuts off (or back on), so nothing changes by accident.', risk: 'careful' },
  ] },
  { group: 'Power user', items: [
    { keys: ['Progrm', 'Shift', 'Esc'], what: 'Power User Mode on/off. Needed for the v-Drive and hotkey layouts.', risk: 'careful', note: 'Tapping Esc before Shift types a Status Report instead.' },
    { keys: ['Progrm', 'F1'], what: 'Turn the v-Drive on or off. Eject it on the computer before turning it off.' },
    { keys: ['Progrm', 'F2', 'a key'], what: 'Make a hotkey layout: a copy of the current layout, loaded with Progrm + that key.' },
    { keys: ['Progrm', 'Shift', 'U'], what: 'Install firmware from firmware/update.upd. Don\'t type or unplug for 12 seconds.', risk: 'careful' },
  ] },
  { group: 'Resets', items: [
    { keys: ['Progrm', 'Shift', 'F9'], what: 'Soft reset: erases the remaps and macros in the current layout only.', risk: 'erase' },
    { keys: ['Progrm', 'F12', 'while plugging in'], what: 'Rescue reset: starts with the factory QWERTY layout without reading your files, which are kept.' },
    { keys: ['Progrm', 'F9', 'while plugging in'], what: 'Hard reset: erases qwerty.txt, dvorak.txt and settings. Hotkey layouts are kept.', risk: 'erase' },
    { keys: ['Progrm', 'Print Scrn', 'while plugging in'], what: 'Turn the v-Drive on as the keyboard starts.' },
  ] },
];

// ---------------------------------------------------------------------------
// Troubleshooting (manual sections 3.2, 6, 7, 8, 9). Each has steps and,
// where the editor can help, an action id the app turns into a button.

export const TROUBLES = [
  { id: 'dead', title: 'The keyboard stopped typing', steps: [
    'Unplug it and plug it straight into the computer (not a hub, KVM switch or dock).',
    'Rescue reset: unplug, hold Progrm + F12 and plug it back in. The four lights flash four times. The keyboard starts with the factory layout without reading your files, so they are kept. Then open the v-Drive here and fix or back up your files.',
    'If that doesn\'t help: hard reset. Unplug, hold Progrm + F9 and plug it back in; release when the lights flash. This erases qwerty.txt, dvorak.txt and settings, so download a backup first if you still can.',
    'Very old firmware (2017 or earlier) used Ctrl + F9 for the hard reset. If Ctrl seems stuck afterwards, tap the right Ctrl key.',
  ], actions: ['backup'] },
  { id: 'nochange', title: 'My changes don\'t do anything', steps: [
    'The keyboard reads its files when the v-Drive is turned off. After saving, eject the drive on the computer, then press Progrm + F1.',
    'Or reload the layout without closing the drive: Progrm + F3 (QWERTY), Progrm + F4 (Dvorak) or Progrm + the hotkey.',
    'Check that you edited the layout the keyboard is using: a Status Report (Progrm + Esc) shows the active layout file.',
    'Use the Key tester above the keyboard picture to see what each key sends now.',
  ] },
  { id: 'eject', title: 'The v-Drive won\'t eject, or “Disk not ejected properly”', steps: [
    'Close any file from the drive that is open in another app, and leave the drive\'s folder in Finder or File Explorer, then eject again.',
    'Windows: right-click the ADVANTAGE2 drive and choose Eject. Wait for “Safe to remove”, then press Progrm + F1.',
    'Mac: eject it in Finder (or run diskutil unmount /Volumes/ADVANTAGE2 in Terminal), then press Progrm + F1.',
    'On a 4MB keyboard, if it still says the drive is busy, it is safe to ignore and press Progrm + F1.',
  ] },
  { id: 'nodrive', title: 'The v-Drive doesn\'t appear', steps: [
    'Turn on Power User Mode first: Progrm + Shift + Esc (the lights flash four times), then Progrm + F1.',
    'It can take up to 12 seconds to appear.',
    'Or hold Progrm + Print Scrn while plugging the keyboard in.',
    'Mac: look in Finder\'s sidebar under Locations. Windows: look in This PC. Linux and ChromeOS: look in Files.',
  ] },
  { id: 'garbled', title: 'The Status Report comes out garbled', steps: [
    'Lower the Status Report speed (Keyboard settings below, or status_play_speed in state.txt). KVM switches make this more likely.',
    'Open a plain text editor before pressing Progrm + Esc.',
  ], actions: ['slowStatus'] },
  { id: 'macros', title: 'Macros don\'t play, or play wrong', steps: [
    'Check the macro speed isn\'t 0: Progrm + F10 then a number 1–9 turns macros back on.',
    'Try a slower speed for that macro (Macros tab, Playback speed), or add a short delay where it goes wrong.',
    'Macros started with only the Windows key held may open the Start menu: the Checks list offers Kinesis\'s fix.',
    'While a macro plays, other keys are ignored.',
    'Macros are stored per layout: one recorded in QWERTY isn\'t in Dvorak or hotkey layouts.',
  ] },
  { id: 'odd', title: 'Keys act strangely', steps: [
    'Key remapping software (Karabiner-Elements, AutoHotkey, PowerToys Keyboard Manager) can interfere with the keyboard\'s own programming. Turn it off to test.',
    'KVM switches, USB hubs and docks can cause missing or doubled keys.',
    'Media keys and mouse clicks don\'t work while the v-Drive is open.',
    'On a Mac, Scroll Lock in Mac thumb mode is the Power key; in Windows the same key shuts the computer down.',
    'Program Lock (Progrm + Shift + L) stops accidental programming.',
  ] },
  { id: 'firmware', title: 'Firmware update didn\'t finish', steps: [
    'Wait 15 seconds, then tap Keypad: when its light comes on, the keyboard is ready.',
    'If it doesn\'t wake up, unplug it, hold Progrm + F9 (hard reset) and plug it back in, then restore your backup.',
  ] },
  { id: 'twomb', title: 'Older 2MB keyboards: avoiding damaged files', steps: [
    'Update the firmware to 1.0.431 or newer before editing files on a computer.',
    '“Condition” the layout files first, with the v-Drive off: Progrm + F5 then Progrm + F7 (or F6) for QWERTY; Progrm + F4 then Progrm + F7 for Dvorak; then Progrm + F3 to go back to QWERTY.',
    'If Windows offers to “scan and fix” the drive, let it. Don\'t create or rename files on the drive yourself.',
  ] },
];

// ---------------------------------------------------------------------------
// Status Report (Progrm + Esc). Lines look like "Label> value", and two have
// a legend in the middle: "Macro play speed> off=0, slow=1, normal=3, fast=9> 3".

const REPORT_FIELDS = [
  ['model', /^model$/],
  ['firmware', /^firmware$/],
  ['layout', /^active layout/],
  ['thumbMode', /^thumb/],
  ['macroSpeed', /^macro play/],
  ['statusSpeed', /^status report/],
  ['keyClick', /^keyclick/],
  ['toggleTone', /^toggle tone/],
  ['macros', /^stored macros/],
  ['remaps', /^keys remapped/],
  ['powerUser', /^power user/],
];

/** Parse a pasted Status Report. Returns null if nothing in it looks like one. */
export function parseStatusReport(text) {
  const out = {};
  for (const raw of String(text || '').split(/\r?\n/)) {
    const i = raw.indexOf('>');
    if (i < 0) continue;
    const label = raw.slice(0, i).trim().toLowerCase();
    const value = raw.slice(raw.lastIndexOf('>') + 1).trim();
    const f = REPORT_FIELDS.find(([, re]) => re.test(label));
    if (f) out[f[0]] = value;
  }
  if (!out.model && !out.firmware) return null;
  for (const k of ['macroSpeed', 'statusSpeed', 'macros', 'remaps']) {
    if (out[k] != null && /^\d+$/.test(out[k])) out[k] = Number(out[k]);
  }
  for (const k of ['keyClick', 'toggleTone', 'powerUser']) {
    if (out[k] != null) out[k] = /^(on|true|yes|enabled?)$/i.test(out[k]);
  }
  if (out.thumbMode) out.thumbMode = normaliseThumbMode(out.thumbMode);
  out.powerUser ??= false; // the line only appears when Power User Mode is on
  return out;
}

/** 'windows' | 'mac' | 'pc' from a Status Report or state.txt value. */
export function normaliseThumbMode(v) {
  const x = String(v || '').toLowerCase();
  if (x.startsWith('mac')) return 'mac';
  if (x === 'pc') return 'pc';
  if (x.startsWith('win')) return 'windows';
  return null;
}

export const THUMB_MODES = {
  windows: { name: 'Windows', keys: 'Progrm + F7' },
  mac: { name: 'Mac', keys: 'Progrm + F5' },
  pc: { name: 'PC', keys: 'Progrm + F6' },
};

// ---------------------------------------------------------------------------
// The computer the editor runs on, and what suits it.

/** 'mac' | 'windows' | 'linux' | 'chromeos' | 'other' */
export function detectOS(nav = globalThis.navigator) {
  const p = `${nav?.userAgentData?.platform || ''} ${nav?.platform || ''} ${nav?.userAgent || ''}`.toLowerCase();
  if (/cros|chrome os|chromeos/.test(p)) return 'chromeos';
  if (/mac|iphone|ipad/.test(p)) return 'mac';
  if (/win/.test(p)) return 'windows';
  if (/linux|x11|bsd/.test(p)) return 'linux';
  return 'other';
}

export const OS_NAMES = { mac: 'a Mac', windows: 'Windows', linux: 'Linux', chromeos: 'a Chromebook', other: 'this computer' };

/**
 * Recommended setup for an OS: thumb key mode, key names, function-key preset.
 * @returns {{mode:'windows'|'mac'|'pc', mac:boolean, preset:string|null, tips:string[]}}
 */
export function osAdvice(os) {
  switch (os) {
    case 'mac':
      return { mode: 'mac', mac: true, preset: 'mac-fkeys', tips: [
        'Mac thumb keys put Command where your thumbs rest. Swap in the Mac keycaps that came with the keyboard.',
        'In Mac mode Scroll Lock is the Power key. Don\'t use that layout on a Windows PC: there it shuts the computer down at once.',
        'If macOS shows the Keyboard Setup Assistant when you plug in, follow it or close it.',
      ] };
    case 'windows':
      return { mode: 'windows', mac: false, preset: 'windows-fkeys', tips: [
        'Windows thumb keys are the factory setting, with a Windows key on the right thumb.',
        'Need a right Alt (AltGr) too? It\'s on the keypad layer of F2; remap it where you like.',
      ] };
    case 'linux':
      return { mode: 'pc', mac: false, preset: null, tips: [
        'PC thumb keys replace the Windows (Super) key with right Alt, which many Linux layouts use as AltGr or Compose. Keep Windows mode if your desktop uses Super a lot (GNOME, KDE).',
        'The editor runs in Chrome, Chromium, Edge or Brave on Linux. Firefox can open and download files but not save to the keyboard.',
        'For Status Reports, open a plain text editor such as gedit or Kate first.',
      ] };
    case 'chromeos':
      return { mode: 'windows', mac: false, preset: null, tips: [
        'ChromeOS treats the Windows key as the Search/Launcher key, so Windows thumb keys work well.',
        'The v-Drive appears in the Files app.',
      ] };
    default:
      return { mode: 'windows', mac: false, preset: null, tips: [] };
  }
}
