// Build the two things people download or visit. No dependencies.
//
//   dist/site/                          the website (GitHub Pages): installable, works offline
//   dist/advantage2-layout-editor.html  one file to download and double-click
//
// The single file is made by wrapping each module in src/ in a function and
// turning its imports into reads from the modules it depends on. That's
// enough for this project's plain `import { a, b as c } from './x.js'` and
// `export function|const|class` style; the build fails loudly on anything else.
//
// Usage: node scripts/build.mjs   (GITHUB_REPOSITORY=owner/name adds a source link)

import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const site = join(dist, 'site');
const SINGLE = 'advantage2-layout-editor.html';
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const repo = process.env.GITHUB_REPOSITORY || '';

const read = (p) => readFile(join(root, p), 'utf8');

// ---------------------------------------------------------------------------
// Bundle src/ into one script

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+)\.js';\s*$/gm;
const EXPORT_RE = /^export\s+(?:async\s+)?(function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm;

async function bundle(entry) {
  const order = [];
  const seen = new Set();
  const mods = new Map();
  async function visit(name) {
    if (seen.has(name)) return;
    seen.add(name);
    const code = await read(`src/${name}.js`);
    const imports = [...code.matchAll(IMPORT_RE)].map((m) => ({
      from: m[2],
      names: m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
        const [orig, alias] = s.split(/\s+as\s+/);
        return alias ? `${orig}: ${alias}` : orig;
      }),
    }));
    for (const i of imports) await visit(i.from);
    let body = code.replace(IMPORT_RE, '');
    const exports = [...body.matchAll(EXPORT_RE)].map((m) => m[2]);
    body = body.replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/gm, '');
    const leftover = /^\s*(import|export)\b/m.exec(body);
    if (leftover) throw new Error(`src/${name}.js: unsupported ${leftover[1]} syntax for the single-file build:\n${body.slice(leftover.index, leftover.index + 80)}`);
    mods.set(name, { imports, exports, body });
    order.push(name);
  }
  await visit(entry);
  const id = (n) => `__mod_${n.replace(/\W/g, '_')}`;
  return order.map((n) => {
    const m = mods.get(n);
    const head = m.imports.map((i) => `const { ${i.names.join(', ')} } = ${id(i.from)};`).join('\n');
    return `// ---- src/${n}.js\nconst ${id(n)} = (() => {\n${head}\n${m.body}\nreturn { ${m.exports.join(', ')} };\n})();\n`;
  }).join('\n');
}

// ---------------------------------------------------------------------------

const samples = {};
for (const f of await readdir(join(root, 'samples/active'))) samples[f] = await read(`samples/active/${f}`);

const srcFiles = (await readdir(join(root, 'src'))).filter((f) => f.endsWith('.js')).sort();
const hash = createHash('sha256');
for (const f of ['index.html', 'styles.css', 'manifest.webmanifest', ...srcFiles.map((f) => `src/${f}`)]) hash.update(await read(f));
const buildId = hash.digest('hex').slice(0, 10);
const versionText = `v${pkg.version}`;

function stamp(html) {
  html = html.replace('<span class="muted" id="build-version"></span>', `<span class="muted" id="build-version">· ${versionText}</span>`);
  if (repo) html = html.replace('<a href="" target="_blank" rel="noopener" id="source-link" hidden>', `<a href="https://github.com/${repo}" target="_blank" rel="noopener" id="source-link">`);
  return html;
}

const html = stamp(await read('index.html'));

// --- Single file
const css = await read('styles.css');
const js = await bundle('app');
const scriptSafe = (s) => {
  if (/<\/script/i.test(s)) throw new Error('Inline script contains "</script": the single-file build would break.');
  return s;
};
let single = html
  .replace(/[ \t]*<!-- web-only -->[\s\S]*?<!-- \/web-only -->\n?/g, '')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${css}</style>`)
  .replace('<script type="module" src="src/app.js"></script>', () =>
    `<script>globalThis.ADV2_SAMPLES = ${scriptSafe(JSON.stringify(samples))};</script>\n  <script type="module">\n${scriptSafe(js)}</script>`)
  .replace('<head>', `<head>\n  <!-- ${pkg.name} ${versionText} (${buildId}), single-file build. GPL-3.0. -->`);
const icon = (await read('icons/icon.svg')).replace(/"/g, "'").replace(/#/g, '%23');
single = single.replace('<meta name="theme-color"', `<link rel="icon" href="data:image/svg+xml,${icon}">\n  <meta name="theme-color"`);
for (const leftover of ['src/', 'styles.css', 'web-only']) {
  if (single.includes(`"${leftover}`) || single.includes(`<!-- ${leftover}`)) throw new Error(`Single file still references ${leftover}`);
}

// --- Site
await rm(dist, { recursive: true, force: true });
await mkdir(site, { recursive: true });
await writeFile(join(site, 'index.html'), html);
for (const p of ['styles.css', 'manifest.webmanifest', 'LICENSE']) await cp(join(root, p), join(site, p));
for (const d of ['src', 'samples', 'icons']) await cp(join(root, d), join(site, d), { recursive: true });
await writeFile(join(site, SINGLE), single);

const siteFiles = ['./', 'index.html', 'styles.css', 'manifest.webmanifest',
  ...srcFiles.map((f) => `src/${f}`),
  ...Object.keys(samples).map((f) => `samples/active/${f}`),
  'icons/icon.svg', 'icons/icon-192.png'];
let sw = await read('sw.js');
sw = sw.replace("const VERSION = 'dev';", `const VERSION = '${buildId}';`)
  .replace(/const FILES = \[[\s\S]*?\];/, `const FILES = ${JSON.stringify(siteFiles, null, 2)};`);
await writeFile(join(site, 'sw.js'), sw);
await writeFile(join(site, '.nojekyll'), '');

await writeFile(join(dist, SINGLE), single);
console.log(`Built ${versionText} (${buildId})\n  dist/site/  (${siteFiles.length} cached for offline)\n  dist/${SINGLE}  (${Math.round(single.length / 1024)} KB)`);
