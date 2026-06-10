const CACHE = 'meter-app-v3';
const URLS = [
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/config.js',
  'js/state.js',
  'js/store.js',
  'js/providers.js',
  'js/image-utils.js',
  'js/export.js',
  'js/ui/theme.js',
  'js/ui/toast.js',
  'js/ui/modal.js',
  'js/ui/nav.js',
  'js/ui/image-list.js',
  'js/ui/image-preview.js',
  'js/ui/progress-bar.js',
  'js/ui/result-card.js',
  'js/ui/report.js',
  'js/ui/recognize.js',
  'js/ui/results.js',
  'js/ui/settings.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(URLS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  e.waitUntil(clients.claim());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.open(CACHE).then(c =>
      c.match(e.request).then(r => r || fetch(e.request))
    )
  );
});
