// 在背景收通知；另外存一份畫面，網路不好時也打得開。
// 同一個檔案會登記很多次：整個網站一次，每一趟旅行各一次（見 push.js）
const PAGE = 'split-page';
const FILES = [
  './',
  'style.css',
  'app.js',
  'google.js',
  'clock.js',
  'look.js',
  'solo.js',
  'pace.js',
  'day.js',
  'buy.js',
  'photo.js',
  'camera.js',
  'vendor/jsqr.js',
  'vendor/qrcode.js',
  'sheets.js',
  'skills.js',
  'place.js',
  'push.js',
  'templates/new-trip.json',
  'manifest.webmanifest',
  'manifest-iphone.webmanifest',
  'icons/192.png',
  'icons/180.png'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(PAGE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// 有網路就用最新的畫面，沒有網路才用存起來的。
// no-cache 是每次都先問 GitHub 有沒有新版，不然瀏覽器會用十分鐘內的舊檔案，新舊混在一起
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    (async () => {
      const saved = await caches.open(PAGE);
      try {
        const res = await fetch(url.href, { cache: 'no-cache' });
        if (!res.ok) return res;
        await saved.put(url.origin + url.pathname, res.clone());
        const headers = new Headers(res.headers);
        headers.set('Cache-Control', 'no-cache'); // 瀏覽器自己的記憶體也不要留舊的
        return new Response(res.body, { status: res.status, headers });
      } catch (err) {
        return (await saved.match(url.origin + url.pathname)) || Response.error();
      }
    })()
  );
});

self.addEventListener('push', e => {
  let message = { title: '旅遊錢錢助手', body: '有人記了一筆還錢。' };
  try {
    message = e.data.json();
  } catch (err) {
    /* 內容讀不到，就用上面那句 */
  }
  e.waitUntil(self.registration.showNotification(message.title, { body: message.body, icon: 'icons/192.png' }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    (async () => {
      const saved = await (await caches.open('split-url')).match(self.registration.scope);
      const url = saved ? await saved.text() : new URL('./', self.location).href;
      const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const same = pages.find(p => p.url.split('#')[0] === url);
      return same ? same.focus() : self.clients.openWindow(url + '#debts');
    })()
  );
});
