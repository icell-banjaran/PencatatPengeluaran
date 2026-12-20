/* Service Worker - Catat Keluarga */
/* Naikkan CACHE_VERSION setiap kali ada file aplikasi yang berubah. */
const CACHE_VERSION = 'ck-v12';

const DAFTAR_CACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/main.js',
  'js/kategori.js',
  'js/format.js',
  'js/store.js',
  'js/csv.js',
  'js/ai.js',
  'js/screens/catat.js',
  'js/screens/ringkasan.js',
  'js/screens/riwayat.js',
  'js/screens/pengaturan.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'buat-ikon.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(DAFTAR_CACHE))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((daftar) => {
      // Versi baru "menggantikan" versi lama bila ada cache selain versi sekarang.
      const adaVersiLama = daftar.some((nama) => nama !== CACHE_VERSION);
      return Promise.all(
        daftar
          .filter((nama) => nama !== CACHE_VERSION)
          .map((nama) => caches.delete(nama))
      ).then(() => self.clients.claim()).then(() => {
        // Kirim pesan ke halaman saat versi baru siap (bukan instal pertama).
        if (adaVersiLama) {
          self.clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((daftarKlien) => {
              for (const klien of daftarKlien) klien.postMessage('VERSI_BARU_SIAP');
            });
        }
      });
    })
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Semua request lintas domain (termasuk API AI provider mana pun)
  // tidak pernah melewati cache.
  if (url.origin !== self.location.origin) {
    return;
  }
  if (event.request.method !== 'GET') {
    return;
  }

  // Cache-first untuk file aplikasi.
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((dariCache) => {
      if (dariCache) {
        return dariCache;
      }
      return fetch(event.request)
        .then((respons) => {
          if (respons.ok && url.origin === self.location.origin) {
            const salinan = respons.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, salinan));
          }
          return respons;
        })
        .catch(() => {
          // Fallback navigasi ke halaman utama saat offline.
          if (event.request.mode === 'navigate') {
            return caches.match('index.html');
          }
          return Response.error();
        });
    })
  );
});

// Beri tahu halaman saat service worker baru menunggu (versi baru siap).
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
