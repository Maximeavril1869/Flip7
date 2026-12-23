/* Service worker : le jeu fonctionne hors ligne une fois chargé. */
const VERSION = 'flip7-v6';
const FILES = [
  './', './index.html', './style.css?v=6', './engine.js?v=6', './en-ligne.js?v=6', './app.js?v=6', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './vengeance/', './vengeance/index.html', './vengeance/outils.js?v=6', './vengeance/jeu.js?v=6', './vengeance/vue.js?v=6', './vengeance/en-ligne.js?v=6', './vengeance/noyau.js?v=6', './vengeance/noyau.css?v=6'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(FILES.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('flip7-v') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Réseau d'abord (sans cache HTTP), cache en secours hors ligne : une mise à jour est vue dès le lancement.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;   // Supabase & co : jamais via le cache
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match(e.request.url.includes('/vengeance/') ? './vengeance/index.html' : './index.html')))
  );
});
