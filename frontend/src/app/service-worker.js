/**
 * 在背景收通知；另外存一份畫面，網路不好時也打得開。
 * 同一個檔案會登記很多次：整個網站一次，每一趟旅行各一次（見 features/notifications）。
 * 網址一定要是 sw.js，以前安裝過的才會更新到新的。
 */
const PAGE = 'split-page';
const TRIP_URL = 'split-url';
const DEBTS_HASH = '#debts';
const FALLBACK = { title: '旅遊錢錢助手', body: '有人記了一筆還錢。' };

/** build 的時候換成這一版所有的檔案。 */
const FILES = __PRECACHE_FILES__;

async function savePage() {
  const cache = await caches.open(PAGE);
  await cache.addAll(FILES.map(file => new Request(file, { cache: 'no-cache' })));
}

/** 舊版的檔案不用留著。 */
async function dropOldFiles() {
  const cache = await caches.open(PAGE);
  const current = new Set(FILES.map(file => new URL(file, self.location).href));
  const requests = await cache.keys();
  await Promise.all(requests.filter(request => !current.has(request.url)).map(request => cache.delete(request)));
}

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(savePage());
});

self.addEventListener('activate', event => event.waitUntil(Promise.all([dropOldFiles(), self.clients.claim()])));

/**
 * 有網路就用最新的畫面，沒有網路才用存起來的。
 * no-cache 是每次都先問有沒有新版，不然瀏覽器會用十分鐘內的舊檔案，新舊混在一起。
 */
async function respond(request) {
  const { origin, pathname, href } = new URL(request.url);
  const cache = await caches.open(PAGE);
  try {
    const response = await fetch(href, { cache: 'no-cache' });
    if (!response.ok) return (await cache.match(origin + pathname)) || response; // 剛換新版的時候，開著的舊畫面還會要舊的檔案
    await cache.put(origin + pathname, response.clone());
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-cache'); // 瀏覽器自己的記憶體也不要留舊的
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return (await cache.match(origin + pathname)) || Response.error();
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method === 'GET' && new URL(request.url).origin === self.location.origin) event.respondWith(respond(request));
});

function readMessage(data) {
  try {
    return data.json();
  } catch {
    return FALLBACK;
  }
}

self.addEventListener('push', event => {
  const { title, body } = readMessage(event.data);
  event.waitUntil(self.registration.showNotification(title, { body, icon: 'icons/192.png' }));
});

/** 按下通知就打開那一團的分帳。已經開著就切過去。 */
async function openTrip() {
  const saved = await (await caches.open(TRIP_URL)).match(self.registration.scope);
  const url = saved ? await saved.text() : new URL('./', self.location).href;
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const opened = pages.find(page => page.url.split('#')[0] === url);
  return opened ? opened.focus() : self.clients.openWindow(url + DEBTS_HASH);
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(openTrip());
});
