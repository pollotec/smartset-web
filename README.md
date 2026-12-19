# Advantage2 Layout Editor (web)

A browser-based editor for the **Kinesis Advantage2** keyboard: remaps, tap-and-hold keys,
macros and keyboard settings. It reads and writes the same text files as Kinesis's
SmartSet app, straight on the keyboard's v-Drive, with nothing to install.

> Unofficial. Not made or supported by Kinesis. Based on Kinesis's open-source
> [SmartSetApps](https://github.com/KinesisCorporation/SmartSetApps) (GPL-3.0).

## Why

The official Advantage2 SmartSet app for macOS is an Intel-only (x86_64) Lazarus/Free Pascal
build that runs on Apple Silicon only through Rosetta 2, which Apple is phasing out. But the
app never talks to the keyboard over USB. It edits plain text files on the keyboard's
virtual drive. A web page can do that too, on any OS.

## Get it

Three ways, all the same app:

- **Use it online:** open the hosted page (GitHub Pages). Nothing is uploaded: your files
  stay on your computer.
- **Install it as an app:** on the hosted page, Chrome and Edge offer **Install** in the address
  bar; in Safari choose **File → Add to Dock**. It then opens in its own window and works
  offline.
- **Download one file:** get `advantage2-layout-editor.html` from the latest release (or the
  page's footer) and double-click it. No server, install or internet needed. Chrome and
  Edge can save straight to the keyboard from it.

**Mac app with an icon:** `scripts/make-mac-app.sh` puts an *Advantage2 Layout Editor* app in
`/Applications`. It opens the editor in a new, maximized browser window (Chrome, Edge or Brave
when installed, so it can save straight to the keyboard; otherwise the default browser). The
first time, macOS asks whether the app may control the browser: that is only to size the window. It opens the
website, so it is always up to date; offline it opens a copy built into the app. Pass another
folder to install elsewhere, set `ADV2_URL` to open another copy of the website, or
`ADV2_URL=local` to always use the built-in copy.

## Use it

1. Turn on the keyboard's v-Drive: **Progrm + F1**. A drive named `ADVANTAGE2` (or `KINESIS KB`) appears.
2. Open the editor and click **Open keyboard drive…**, then pick that drive.
   The editor remembers it, so next time the button reads **Open ADVANTAGE2** and opens the drive
   without the folder picker. In Chrome, choose **Allow on every visit** when it asks to edit
   the drive: from then on the editor opens the drive by itself, or waits and opens it as soon
   as you press Progrm + F1. (Browsers never let a page find a drive on its own, so the very
   first time you pick it yourself.)
   If the editor is installed as an app, the button opens the folder picker already on the
   drive instead, since Chrome may not show its permission prompt in an app window.
3. Click a key to remap it, make it tap-and-hold, or give it macros. Switch between the
   QWERTY / Dvorak files and the top / keypad layers in the toolbar.
   With no key selected, **Presets** set up the function row like a Mac or Windows laptop:
   media keys, volume, search, emoji, screenshots, and Cut/Copy/Paste on Print Screen,
   Scroll Lock and Pause. The preset shown follows the Windows / Mac switch.
4. Click **Save to keyboard**, then turn the v-Drive off with **Progrm + F1**.

| Browser | How saving works |
|---|---|
| Chrome, Edge, Brave, Arc, Opera | Saves directly to the drive (File System Access API). |
| Safari, Firefox | Open the `.txt` files from the drive's `active` folder, edit, then copy the downloaded files back. |

**Backup** downloads the files as they were when loaded. Before each direct save, the
previous contents are also kept in the browser's local storage.

## Function key labels

The Advantage2's function keys are small and unlabelled for special functions, so the
editor shows a label strip under each half's function row, with an icon for whatever
each key now does (media, volume, brightness, search, Cut/Copy/Paste…).

The **Function key label strip** section prints the same strips to stick on the keyboard:

- **Print** on a 4×6″ shipping label, or on US Letter / A4 sticker paper (several sets per sheet).
- **Download SVG** to edit in Inkscape, Illustrator, Affinity, Figma or Canva, or **PNG**
  (203 dpi for thermal label printers, 300 dpi otherwise).
- Icons follow the layout automatically; any key can be given a different icon, text or nothing.
- **Black on white** or **white on black** strips.
- **Icon size** sets the icons' height as a percentage of the strip (100% by default).
- Sizes default to a real Advantage2 (keys 0.48″ apart: 0.275″ icons, 0.206″ gaps, 0.22″ tall),
  printed at 100%, the printer's default. A 1-inch ruler on the page checks that the printer
  didn't rescale it.

The icons (`src/icons.js`) were drawn for this project and are GPL-3.0 like the rest.

## Firmware (beta)

The **Firmware** section reads `version.txt` and compares it with the latest US release
recorded in `src/firmware.js`. It also flags layout features your firmware doesn't support
(tap-and-hold and Hyper/Meh need 1.0.516, remapping to Insert needs 1.0.521). To update,
it follows Kinesis's documented procedure:

1. You download the `.upd` file from Kinesis. A web page can't fetch it for you: the zip is
   password-protected with the keyboard's model number.
2. The editor checks the file (unzipped? right 2MB/4MB size? newer than installed?).
3. It copies the file to `firmware/update.upd` on the drive and reads it back to confirm.
4. You eject the drive and press **Progrm + Shift + U**, then wait about 12 seconds.

Kinesis doesn't publish a machine-readable "latest version", so when a new release comes
out, update `LATEST` in `src/firmware.js`.

The update guide is marked **beta** until someone confirms it on a real keyboard. If you
use it, please say how it went in an [issue](https://github.com/pollotec/smartset-web/issues).

## What it edits

| File (in `active/`) | Contents |
|---|---|
| `qwerty.txt`, `dvorak.txt` | `[caps]>[lctrl]` remaps, `[caps]>[escape][t&h250][lctrl]` tap-and-hold, `{lctrl}{d}>{speed5}{h}{i}` macros. `kp-` marks keypad-layer keys. |
| `state.txt` | Startup layout, macro speed, status-report speed, key-click and toggle tones, v-Drive auto-open. Read-only on 2MB firmware, as in the official app. |
| `version.txt` | Read only, to show the firmware version. |

Lines the editor did not change are written back byte-for-byte. Lines it does not
understand are kept and listed under “Lines this editor doesn't understand”. Line endings
(CRLF or LF) are preserved.

## Develop

No dependencies, and no build step while developing: plain ES modules.

```bash
npm test             # tests (node:test)
npm start            # serves the source at http://127.0.0.1:8173
npm run build        # makes dist/site/ and dist/advantage2-layout-editor.html
npm run start:dist   # builds, then serves dist/site/ at http://127.0.0.1:8174
```

The build (`scripts/build.mjs`) adds offline support to the site (`sw.js`, network first, so
visitors always get the newest version when online) and makes the single file by inlining
the CSS, the modules and the demo files. The offline cache is off on localhost; add `?sw`
to the address to test it.

## Publish

`.github/workflows/deploy.yml` runs the tests and the build on every push and pull request.

- **Website:** pushes to `main` deploy to GitHub Pages. One-time setup: in the repository's
  **Settings → Pages**, set **Source** to **GitHub Actions**.
- **Releases:** move the `Unreleased` notes in `CHANGELOG.md` under a new version heading,
  set the same `version` in `package.json`, commit, then push a tag such as `v1.1.0`. The
  workflow creates a GitHub release with that changelog entry as its notes and the
  single-file app attached. It refuses to release if the tag, `package.json` and changelog
  don't agree.

- `src/keys.js`: key names, the 89 physical positions for each layout/layer, and the on-screen geometry (from `GetConfigKeys` and `Get*LayerAdv2` in the Kinesis source).
- `src/layout-file.js`: layout-file parser and serialiser.
- `src/state-file.js`: `state.txt` and `version.txt`.
- `src/drive.js`: v-Drive access, the download fallback, and copying firmware to the drive.
- `src/presets.js`: the Mac and Windows function-row presets.
- `src/firmware.js`: firmware version check and update-file checks.
- `src/app.js`: UI.

The sample files in `samples/active/` come from the Kinesis repo and power **Try the demo**.

## License

GPL-3.0, like the SmartSet source it is derived from. See `LICENSE`.
