// state.txt (keyboard settings) and version.txt (firmware info).
// Only the settings the official Advantage2 app edits are editable here;
// every other line is kept unchanged.

export const SETTINGS = [
  { key: 'startup_file', label: 'Layout loaded at startup', type: 'select', options: ['qwerty.txt', 'dvorak.txt'] },
  { key: 'macro_speed', label: 'Macro playback speed', type: 'range', min: 0, max: 9,
    help: '0 turns macros off; 1 is slowest, 9 is fastest. Individual macros can override it.' },
  { key: 'status_play_speed', label: 'Status report speed', type: 'range', min: 0, max: 4,
    help: 'How fast Progrm + Esc types the status report. 0 turns it off; higher is faster.' },
  { key: 'key_click_tone', label: 'Key click sound', type: 'toggle', on: 'ON', off: 'OFF' },
  { key: 'toggle_tone', label: 'Toggle tones (Caps Lock, Keypad…)', type: 'toggle', on: 'ON', off: 'OFF' },
  { key: 'v_drive_open_on_startup', label: 'Open v-Drive automatically at startup', type: 'toggle', on: 'ON', off: 'off' },
];

export class StateDoc {
  constructor(text) {
    this.eol = text.includes('\r\n') ? '\r\n' : '\n';
    this.lines = text.split(/\r?\n/);
    this.finalNewline = this.lines.length > 1 && this.lines[this.lines.length - 1] === '';
    if (this.finalNewline) this.lines.pop();
    this.changed = false;
  }

  #index(key) {
    return this.lines.findIndex((l) => l.trim().toLowerCase().startsWith(key + '='));
  }

  get(key) {
    const i = this.#index(key);
    return i < 0 ? undefined : this.lines[i].slice(this.lines[i].indexOf('=') + 1).trim();
  }

  set(key, value) {
    const line = `${key}=${value}`;
    const i = this.#index(key);
    if (i >= 0) {
      if (this.lines[i] === line) return;
      this.lines[i] = line;
    } else {
      this.lines.push(line);
    }
    this.changed = true;
  }

  /** Read a toggle setting as a boolean. */
  isOn(key) {
    return (this.get(key) || '').toLowerCase() === 'on';
  }

  toText() {
    return this.lines.join(this.eol) + (this.finalNewline || this.changed ? this.eol : '');
  }
}

/** Parse version.txt. Settings can only be edited on 4MB firmware (as in the official app). */
export function parseVersion(text) {
  const get = (label) => {
    const m = new RegExp(`^${label}:\\s*(.*)$`, 'im').exec(text || '');
    return m ? m[1].trim() : '';
  };
  const firmware = get('Firmware version');
  return {
    model: get('Model name'),
    firmware,
    bootloader: get('Bootloader version'),
    canEditSettings: /4mb/i.test(text || ''),
  };
}
