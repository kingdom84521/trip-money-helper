import { currentTrip } from '../entities/trip/index.js';
import { watchInstall } from '../features/install-app/index.js';
import { api } from '../shared/api/index.js';
import { dataChanged, repeat } from '../shared/lib/index.js';

const SYNC_EVERY_MS = 60_000;
const CHECK_CLOCK_MS = 1000;

const openTrip = () => (currentTrip.isOpen ? currentTrip.info : null);

/** 每分鐘有變才同步到自己的試算表。 */
function syncRegularly(screen) {
  setInterval(async () => {
    if (document.hidden || !api.account.isConnected) return;
    await api.connection.renewIfExpiring();
    await api.sync.syncIfChanged(openTrip());
    screen.refresh(); // 「幾分鐘前同步」也要更新
  }, SYNC_EVERY_MS);
}

/** 同團的人記的帳、鎖定的行程，最慢一分鐘看得到。回到 app 的時候也會更新。 */
export async function freshen() {
  if (!currentTrip.isOpen) return;
  await Promise.allSettled([api.trips.keepFresh(currentTrip.id), api.planLocks.findPlaces(currentTrip.id)]); // 連不上就先看上次的
  dataChanged.send();
}

/** 每秒看一次分鐘有沒有變，這樣手機睡著再打開、換時區、改時間都會馬上更新。 */
function watchClock(screen) {
  const currentMinute = () => `${api.clock.today()} ${api.clock.minutes()}`;
  let shown = currentMinute();
  const check = () => {
    const now = currentMinute();
    if (document.hidden || screen.isBusy || now === shown) return;
    screen.tick();
    shown = now;
  };
  setInterval(check, CHECK_CLOCK_MS);
  document.addEventListener('visibilitychange', check);
  ['pageshow', 'focus'].forEach(name => addEventListener(name, check));
}

/** 網路斷掉或恢復時，畫面最上面那一條要跟著變。填到一半的時候不動輸入框，所以只換那一條。 */
function watchNetwork(replaceBanner) {
  addEventListener('offline', replaceBanner);
  addEventListener('online', async () => {
    replaceBanner();
    if (!currentTrip.isOpen) return;
    await api.trips.refresh(currentTrip.id).catch(() => {});
    dataChanged.send();
  });
}

export function startBackground(screen, { replaceBanner }) {
  dataChanged.listen(() => screen.refresh());
  watchInstall(() => screen.refresh());
  watchClock(screen);
  watchNetwork(replaceBanner);
  syncRegularly(screen);
  repeat(freshen, SYNC_EVERY_MS);
}

/** 打開 app 之後在背後做的事。 */
export async function catchUp(screen) {
  api.photos.cleanUp().catch(() => {});
  if (await api.developer.refresh()) screen.refresh();
  await api.connection.renewIfExpiring();
  await api.trips.refreshOthers(currentTrip.id);
  screen.refresh();
  if (api.account.isConnected) await api.sync.sync(openTrip());
  if (currentTrip.isOpen) await api.planLocks.findPlaces(currentTrip.id).catch(() => {});
  screen.refresh();
}
