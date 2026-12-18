// Service worker : copie tous les fichiers de l'application sur le téléphone
// pour qu'elle s'ouvre sans connexion.
// Après toute modification d'un fichier, changer VERSION avant de republier.
const VERSION = 'fonte-1.0.0';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/db.js', 'js/store.js', 'js/stats.js', 'js/timer.js', 'js/ui.js', 'js/charts.js', 'js/router.js',
  'js/view-home.js', 'js/view-session.js', 'js/view-programs.js', 'js/view-exercises.js',
  'js/view-history.js', 'js/view-stats.js', 'js/view-settings.js',
  'fonts/sofia-sans.woff2', 'fonts/sofia-sans-extra-condensed.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fonte-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(request);
    } catch (err) {
      if (request.mode === 'navigate') return cache.match('index.html');
      throw err;
    }
  })());
});
