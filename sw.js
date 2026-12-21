// Offline support. Network first, so an online visit always gets the newest
// version; the cached copy is used only when the network can't be reached.
// "no-cache" skips the browser's own copy (GitHub Pages lets it keep pages for
// 10 minutes) and asks the server, which answers "unchanged" cheaply.
// The build replaces VERSION and FILES (see scripts/build.mjs).
const VERSION = 'dev';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'src/app.js',
  'src/backups.js',
  'src/checks.js',
  'src/drive.js',
  'src/firmware.js',
  'src/guide.js',
  'src/icons.js',
  'src/label-strip.js',
  'src/keys.js',
  'src/layout-file.js',
  'src/presets.js',
  'src/state-file.js',
  'samples/active/qwerty.txt',
  'samples/active/dvorak.txt',
  'samples/active/state.txt',
  'samples/active/version.txt',
  'samples/active/q_qwerty.txt',
  'icons/icon.svg',
  'icons/icon-192.png',
];
const CACHE = `adv2-editor-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('adv2-editor-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // A page load's own request can't be copied with new options, so refetch it by address.
  const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req, { cache: 'no-cache' });
  e.respondWith(
    fresh
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});
