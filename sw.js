// BankStats — service worker: permite instalarla como app y abrirla sin conexión.
// Red primero (siempre la última versión publicada); si no hay internet, usa la copia guardada.
// Los datos (Apps Script) nunca se guardan aquí.
const CACHE = 'bankstats-v3';
const SHELL = ['./', 'index.html', 'css/styles.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  ...['core', 'api', 'mes', 'historial', 'inversiones', 'presupuestos', 'patrimonio', 'alertas', 'metas', 'fijos', 'layout', 'registro', 'categorias', 'ui', 'demo', 'app'].map(n => 'js/' + n + '.js')];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // Apps Script u otros: directo a la red
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
