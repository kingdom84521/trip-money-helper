import { api, ApiError, ErrorKind } from '../../../shared/api/index.js';
import { isInstalled, isIPhone, waitAtMost } from '../../../shared/lib/index.js';

/** 通知現在的狀態：可以問、允許了但是這一團還沒打開、已經打開、要先加到主畫面、被擋住、不支援。 */
export const NoticeState = Object.freeze({
  UNKNOWN: 'unknown',
  ASK: 'ask',
  READY: 'ready',
  ON: 'on',
  INSTALL: 'install',
  BLOCKED: 'blocked',
  NONE: 'none'
});

const PATIENCE_MS = 30_000; // 瀏覽器可能把詢問收起來，不要讓畫面一直卡著
const states = new Map(); // 每一團問過瀏覽器的結果
const workers = new Map();

export const noticeState = tripId => states.get(tripId) || NoticeState.UNKNOWN;

async function waitForActive(registration) {
  const starting = registration.installing || registration.waiting;
  if (registration.active || !starting) return registration;
  await new Promise(resolve => {
    starting.addEventListener('statechange', () => starting.state === 'activated' && resolve());
  });
  return registration;
}

/** 每一趟旅行各登記一次，才能只關掉其中一團的通知。 */
function workerFor(tripId) {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  if (!workers.has(tripId)) {
    const registering = navigator.serviceWorker.register('sw.js', { scope: `./trip/${tripId}/` }).then(waitForActive);
    workers.set(
      tripId,
      registering.catch(() => null)
    );
  }
  return workers.get(tripId);
}

async function readState(tripId) {
  if (isIPhone && !isInstalled) return NoticeState.INSTALL;
  const worker = await workerFor(tripId);
  if (!worker || !('PushManager' in window) || !('Notification' in window) || !api.trips.context(tripId).state.pushKey)
    return NoticeState.NONE;
  if (Notification.permission === 'denied') return NoticeState.BLOCKED;
  if (Notification.permission !== 'granted') return NoticeState.ASK;
  return (await worker.pushManager.getSubscription()) ? NoticeState.ON : NoticeState.READY;
}

/** 問瀏覽器現在的狀態。「只有我」的團沒有人會給錢，不用問。 */
export async function checkNotice(tripId) {
  const trip = api.trips.find(tripId);
  if (!trip || trip.solo) return NoticeState.NONE;
  const state = await readState(tripId).catch(() => NoticeState.NONE);
  states.set(tripId, state);
  return state;
}

const decodeKey = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), character => character.charCodeAt(0));

async function subscribe(worker, key) {
  try {
    return await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(key) });
  } catch {
    throw new ApiError(ErrorKind.REJECTED, '這支手機沒有辦法打開通知，請換一個瀏覽器再試。');
  }
}

/** 把這支手機的代碼交給試算表那邊，並記成現在選的這個人。 */
export async function savePhone(tripId) {
  const { state, me } = api.trips.context(tripId);
  const worker = await workerFor(tripId);
  const subscription = (await worker.pushManager.getSubscription()) || (await subscribe(worker, state.pushKey));
  await api.ledger.savePhone(tripId, me, subscription.toJSON());
  api.preferences.rememberNoticeKey(tripId, state.pushKey);
}

/** 換了後端，送通知的金鑰就不一樣，以前登記的收不到。打開的時候自動重新登記，不用再問一次。 */
export async function keepRegistered(tripId) {
  const { pushKey } = api.trips.context(tripId).state;
  if (states.get(tripId) !== NoticeState.ON || api.preferences.noticeKeyOf(tripId) === pushKey) return;
  const worker = await workerFor(tripId);
  await (await worker.pushManager.getSubscription())?.unsubscribe();
  await savePhone(tripId);
}

/** iPhone 規定要在按下按鈕時馬上問，所以前面不能有要等的事。 */
export async function turnOnNotice(tripId) {
  const answer = await waitAtMost(PATIENCE_MS, Notification.requestPermission());
  if (answer !== 'granted') {
    await checkNotice(tripId);
    throw new ApiError(ErrorKind.REJECTED, '沒有允許通知，所以還收不到。');
  }
  await savePhone(tripId);
  states.set(tripId, NoticeState.ON);
}

export async function turnOffNotice(tripId) {
  const worker = await workerFor(tripId);
  const subscription = await worker.pushManager.getSubscription();
  if (subscription) {
    await api.ledger.removePhone(tripId, subscription.endpoint);
    await subscription.unsubscribe();
  }
  states.set(tripId, NoticeState.READY);
}

export const sendTestNotice = tripId => api.ledger.testPush(tripId, api.trips.context(tripId).me);

/** 記下這趟旅行的網址，按下通知時要打開。含通行碼，只存在這支手機。 */
export async function rememberTripUrl(tripId) {
  try {
    const cache = await caches.open('split-url');
    await cache.put(new URL(`./trip/${tripId}/`, location.href).href, new Response(location.href.split('#')[0]));
  } catch {
    /* 存不了，按下通知就打開首頁 */
  }
}
