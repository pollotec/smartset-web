# Changelog

All notable changes to the Advantage2 Layout Editor are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.4.0] - 2026-12-20

### Added
Features from Kinesis's Advantage2 User's Manual:
- **Hotkey layouts**: `q_qwerty.txt`, `5_dvorak.txt` and the like are read from the drive and
  edited alongside QWERTY and Dvorak (menu in the toolbar), and can be deleted.
- **Checks**: finds repeated remaps, delays the keyboard can't play, macros on modifier keys,
  Windows-key-only macros (with Kinesis's fix), capitals in remaps, macros overriding remaps,
  unknown key names, macros turned off and 2MB drives. Keys with problems are outlined.
- Lines turned off with `*` are recognised and can be turned back on.
- **Test keys**: shows what each key sends and lights up the key that does it.
- **Thumb-mode keys**: outlines the 10 keys Progrm + F5/F6/F7 rewrite, with a note on those keys.
- **Set up for this computer**: detects macOS, Windows, Linux or ChromeOS and suggests a thumb
  key mode, key names and preset.
- **Read a Status Report**: paste or type Progrm + Esc into the editor to see the keyboard's
  settings and a firmware check, without the v-Drive.
- **Troubleshooting** and a printable **Keyboard shortcuts** sheet.
- **Backups in this browser**: copies made on opening and before saving can be listed,
  downloaded and restored.
- Presets: **Colemak** letters and **thumb-free typing** on the keypad layer.
- Remaps can type shifted characters (`!`, `@`…) as a one-key macro.
- USB HID codes in files (`[enter]>[88]`) show as key names.
- After saving, the editor shows how to make the keyboard read the changes.

### Fixed
- On phones the toolbar took up most of the screen.

## [1.3.1] - 2026-12-19

### Fixed
- After a new version went up, the website could show the previous one for up to 10 minutes:
  the offline helper accepted the browser's saved copy. It now always checks with the server.

## [1.3.0] - 2026-12-19

### Added
- The editor remembers the keyboard drive, so you pick it only once. After that, **Open
  ADVANTAGE2** reopens it without the folder picker. Choose **Allow on every visit** when
  Chrome asks, and the editor opens the drive by itself, or waits and opens it as soon as you
  turn on the v-Drive with Progrm + F1. "Choose a different drive…" and "Forget it" links sit
  under the button.
- While Chrome is asking for permission, the page says so and where to look, and ignores extra
  clicks until you answer.

### Changed
- The Mac app opens the website in a new, maximized Chrome (or Edge or Brave) window, so it is
  always the latest version and Chrome can remember the drive. It opens the copy built into the
  app only when the website can't be reached. (Before, it opened the built-in copy, which was
  only as new as the app, in an app window without an address bar, where Chrome can't ask to
  edit the drive.) The first time, macOS asks whether the app may control the browser; that is
  only to size the window.

## [1.2.0] - 2026-12-19

### Changed
- Label icons are about 16% larger: they now fill the strip's height (their artwork keeps its
  own small margin), and a new **Icon size** setting (% of strip height) makes them bigger or smaller.

## [1.1.1] - 2026-12-19

### Changed
- Label captions and the 1-inch ruler text are larger (about 9 pt) and solid black, so they
  print cleanly on thermal label printers instead of as grey dots.

## [1.1.0] - 2026-12-19

### Added
- White-on-black label strips, next to the Print button.

### Changed
- Label strips print at 100% (the printer's default) instead of 110%, at the same size as
  before: the defaults are now 0.275″ icons, 0.206″ gaps and a 0.22″ strip. Settings saved
  with the old 110% defaults are converted automatically.
- The label preview is cropped to the strips, so it takes less than half the space.

## [1.0.1] - 2026-12-19

### Fixed
- Mac app icon: no more white square around it in a dark Dock or Finder. With Xcode
  installed, `make-mac-app.sh` now builds a layered icon that macOS 26+ switches
  automatically between light, dark and tinted; without Xcode, the icon has transparent
  corners. The icon is drawn by a small built-in renderer instead of Quick Look.

## [1.0.0] - 2026-12-19

First public release: a browser-based replacement for the Kinesis Advantage2 SmartSet app,
built from Kinesis's GPL-3.0 [SmartSetApps](https://github.com/KinesisCorporation/SmartSetApps)
source. It runs on Apple Silicon and Intel Macs, Windows and Linux, with nothing to install.

### Editing
- Remap any key on the top and keypad layers, for both the QWERTY and Dvorak layout files.
- Tap-and-hold keys, with a delay from 1 to 999 ms (needs firmware 1.0.516 or newer).
- Macros: up to 3 per key with Shift/Ctrl/Alt/Win co-triggers. Add steps by recording
  keystrokes, typing text, using shortcut buttons, picking keys from a list, or editing the
  file text directly. Per-macro playback speed.
- Keyboard settings from `state.txt`: startup layout, macro and status-report speed, key
  click and toggle tones, v-Drive auto-open. These are read-only on 2MB firmware, as in the
  official app.
- Windows and Mac key names.
- Lines the editor didn't change are written back byte-for-byte, with line endings kept.
  Lines it doesn't understand are kept and listed.

### Presets
- **Mac function keys**: brightness, Emoji, Spotlight, screenshot, Mission Control, media
  and volume on F1–F12, and Cut/Copy/Paste on Print Screen, Scroll Lock and Pause.
- **Windows function keys**: Quick Settings, Notifications, Emoji, Search, Snipping Tool,
  Task View, media and volume, and Cut/Copy/Paste.
- The preset shown follows the Windows/Mac switch.

### Function key labels
- An on-screen label strip under each half's function row shows what each key does.
- A printable label strip generator for 4×6″ labels or Letter/A4 sticker sheets, with SVG
  and PNG downloads. Every icon can be changed, and there's a 1-inch ruler to check the
  print scale. Sizes default to measurements from a real Advantage2.
- 22 original vector icons, GPL-3.0.

### Firmware
- Firmware check: reads `version.txt`, compares it with the latest Kinesis release
  (1.0.521), and warns about layout features the installed firmware can't run.
- Guided update (beta): checks the `.upd` file you choose (unzipped? right 2MB/4MB size?
  newer than installed?), copies it to `firmware/update.upd` and verifies it, then walks
  through Kinesis's procedure. It hasn't yet been confirmed on a real keyboard.

### Saving and safety
- Saves straight to the keyboard's v-Drive in Chrome, Edge and Brave. In Safari and
  Firefox it opens the files and downloads the edited copies.
- Backup download, Revert, a browser-side copy of the previous files on each save (last
  10 kept), and a warning before leaving with unsaved changes.
- Demo mode, which needs no keyboard.

### Getting it
- Hosted at https://pollotec.github.io/smartset-web/. It can be installed as an app
  (Chrome/Edge "Install", Safari "Add to Dock") and works offline.
- A single HTML file to download and open from disk.
- `scripts/make-mac-app.sh` makes a Mac app with an icon for `/Applications`.
- Adapts to narrow windows and phones, and follows the system light/dark setting.

[Unreleased]: https://github.com/pollotec/smartset-web/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/pollotec/smartset-web/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/pollotec/smartset-web/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/pollotec/smartset-web/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/pollotec/smartset-web/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/pollotec/smartset-web/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/pollotec/smartset-web/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/pollotec/smartset-web/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/pollotec/smartset-web/releases/tag/v1.0.0
