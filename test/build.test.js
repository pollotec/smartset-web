import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';

test('build makes the site and a self-contained single file', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'pipe' });
  const single = await readFile('dist/advantage2-layout-editor.html', 'utf8');
  assert.doesNotMatch(single, /src="src\/|href="styles\.css"|serviceWorker|manifest\.webmanifest/);
  assert.match(single, /globalThis\.ADV2_SAMPLES = \{/);
  const script = single.slice(single.indexOf('<script type="module">'));
  assert.doesNotMatch(script, /^\s*(import|export)\s/m);
  // Every module the app imports made it in.
  for (const m of ['keys', 'layout-file', 'state-file', 'drive', 'icons', 'presets', 'firmware', 'label-strip', 'app']) assert.ok(script.includes(`// ---- src/${m}.js`), m);

  const sw = await readFile('dist/site/sw.js', 'utf8');
  assert.doesNotMatch(sw, /VERSION = 'dev'/);
  for (const f of JSON.parse(/const FILES = (\[[\s\S]*?\]);/.exec(sw)[1])) {
    if (f !== './') await access(`dist/site/${f}`);
  }
  await access('dist/site/advantage2-layout-editor.html');
});
