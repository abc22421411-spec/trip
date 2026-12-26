/* 中歐行程 · 離線快取
   策略：
   - 網頁本身走「網路優先」，有網路一定拿到最新版，沒網路才用快取
   - Leaflet 程式庫與地圖圖磚走「快取優先」，看過的地圖離線也還在
   這樣在歐洲沒訊號或漫遊很慢的時候，行程仍然打得開。 */

const CACHE = 'trip-v3';
const CORE  = ['./', './index.html'];

const TILE_HOSTS = [
  'basemaps.cartocdn.com',
  'tile.openstreetmap.org',
  'tile.openstreetmap.fr',
  'server.arcgisonline.com',
  'cdnjs.cloudflare.com'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* 網頁本身：網路優先 */
  if (req.mode === 'navigate' || url.pathname.endsWith('index.html')) {
    e.respondWith(
      fetch(req)
        .then(r => {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          return r;
        })
        .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  /* 景點照片：快取優先，只存成功載入的 */
  if (url.origin === self.location.origin && url.pathname.includes('/p/')) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(r => {
        if (r && r.ok) {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return r;
      }))
    );
    return;
  }

  /* 圖磚與函式庫：快取優先，順手存起來 */
  if (TILE_HOSTS.some(h => url.hostname.endsWith(h))) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(r => {
        if (r && (r.ok || r.type === 'opaque')) {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return r;
      }).catch(() => hit))
    );
  }
});
