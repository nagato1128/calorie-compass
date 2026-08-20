/* カロリーコンパス — オフライン用の最小サービスワーカー
   ファイルを更新したら CACHE の数字を1つ上げること(古い画面が残るのを防ぐため) */
var CACHE = 'calorie-compass-v1';
var ASSETS = [
  './',
  './index.html',
  './assets/style.css',
  './assets/foods.js',
  './assets/ingredients.js',
  './assets/recipes.js',
  './assets/app.js',
  './icon.svg',
  './manifest.json'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).catch(function () { }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* ネットワーク優先。つながらない時だけキャッシュを返す */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () { });
      return res;
    }).catch(function () {
      return caches.match(e.request).then(function (r) { return r || caches.match('./index.html'); });
    })
  );
});
