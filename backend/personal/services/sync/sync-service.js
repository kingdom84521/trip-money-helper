import { ErrorKind } from '../../../common/api-error.js';
import { fileKey, markId, privateKey, tabKey } from './file-keys.js';
import { describeOverview } from './overview-content.js';
import { itineraryPage, pagesFor, readItinerary } from './sheet-pages.js';

const VISIBILITIES = [false, true]; // 私人的一份、公開的一份
const FIRST_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 8000;
const MIN_TOKEN_MS = 10_000;
const POLL_MS = 200;
const MS_PER_MINUTE = 60_000;

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export const SyncState = Object.freeze({ PHONE_ONLY: 'phone-only', SYNCING: 'syncing', RECONNECT: 'reconnect', DONE: 'done' });

/**
 * 把每一團同步到使用者自己的試算表。
 *   一列是一筆，用「網站代號」認出是哪一筆，只改內容有變的那幾列，自己在試算表改的格子不會每次都被蓋掉。
 *   「只有我」的團的行程是在試算表填的，每次同步都會讀回來。
 *   「網站備份」存這筆的完整內容，換手機或瀏覽器清掉資料時，連接同一份試算表就會帶回來。
 */
export class SyncService {
  #deps;
  #settled = {}; // 每一團上次同步時的內容
  #isSyncing = false;
  #lastSnapshot = '';
  #error = '';

  /** deps 是 { contexts, trips, records, purchases, account, files, sheets, tabs, overview, photos, clock, isOnline } */
  constructor(deps) {
    this.#deps = deps;
  }

  /** 上次沒有成功的原因，成功了就是空的。 */
  get error() {
    return this.#error;
  }

  /** 同步之前就失敗了，例如沒有拿到權限。 */
  reportFailure(message) {
    this.#error = message;
  }

  dismissFailure() {
    this.#error = '';
  }

  get isSyncing() {
    return this.#isSyncing;
  }

  /** 等正在進行的同步做完。 */
  async waitUntilIdle() {
    while (this.#isSyncing) await pause(POLL_MS);
  }

  /** 同步的狀態，minutes 是幾分鐘以前同步的。 */
  get status() {
    const { account, clock } = this.#deps;
    if (account.get().phoneOnly) return { state: SyncState.PHONE_ONLY };
    if (!account.isConnected) return { state: SyncState.RECONNECT, error: this.error };
    if (this.#isSyncing) return { state: SyncState.SYNCING };
    const { until = 0, at = 0 } = account.get();
    if (until < clock.now() || this.error) return { state: SyncState.RECONNECT, error: this.error };
    return { state: SyncState.DONE, minutes: Math.floor((clock.now() - at) / MS_PER_MINUTE) };
  }

  /** 有變才同步。只有自己的團，行程可能在試算表改過，所以打開的時候每次都讀。 */
  async syncIfChanged(openTrip) {
    if (!this.#deps.account.isConnected) return false;
    const snapshot = this.#snapshot();
    if (snapshot === this.#lastSnapshot && !openTrip?.solo && !this.#deps.photos.hasWaiting()) return false;
    const isDone = await this.sync(openTrip);
    if (isDone) this.#lastSnapshot = snapshot;
    return isDone;
  }

  /** 回傳有沒有成功，沒有成功的原因在 error。 */
  async sync(openTrip) {
    const { token, until = 0 } = this.#deps.account.get();
    if (this.#isSyncing || !token || until - this.#deps.clock.now() < MIN_TOKEN_MS) return false;
    this.#isSyncing = true;
    try {
      await this.#uploadPhotos();
      await this.#syncWithRetries(openTrip);
      this.#error = '';
      return true;
    } catch (error) {
      if (error.kind === ErrorKind.NOT_FOUND) this.#deps.files.forgetList();
      this.#error = error.message;
      return false;
    } finally {
      this.#isSyncing = false;
    }
  }

  /** 圖片存不上去，不影響其他的紀錄。先存圖片，試算表才有圖片的網址。 */
  async #uploadPhotos() {
    try {
      await this.#deps.photos.upload();
    } catch (error) {
      if (error.kind === ErrorKind.UNAUTHORIZED) throw error;
    }
  }

  /** 剛建立的試算表，Google 有時候要過幾秒才準備好，所以先自己再試幾次。每次都從頭讀，不會重複寫。 */
  async #syncWithRetries(openTrip) {
    for (let wait = FIRST_WAIT_MS; ; wait *= 2) {
      try {
        return await this.#syncAll(openTrip);
      } catch (error) {
        this.#deps.sheets.forget(); // 可能寫到一半
        if (!error.retryable || wait > LONGEST_WAIT_MS || !this.#deps.isOnline()) throw error;
        await pause(wait);
      }
    }
  }

  async #syncAll(openTrip) {
    const { account, files, clock } = this.#deps;
    const removed = [...account.get().removed];
    if (this.#mustListFiles()) await files.list();
    await files.trashRemoved();
    for (const trip of this.#syncedTrips()) {
      const isTurnedElsewhere = account.get().was.includes(trip.id);
      if (isTurnedElsewhere || this.#isSettled(trip, { openTrip, removed })) continue;
      await this.#syncFiles(trip, removed);
      this.#settled[trip.id] = this.#contentOf(trip);
    }
    account.update(({ removed: all }) => ({ removed: all.filter(id => !removed.includes(id)), at: clock.now() }));
  }

  /** 還沒選自己是誰的團不同步。 */
  #syncedTrips() {
    return this.#deps.trips.all().filter(trip => (trip.solo || trip.me) && this.#deps.trips.stateOf(trip.id));
  }

  #mustListFiles() {
    const { account, files } = this.#deps;
    if (!files.isListed) return true;
    const { was } = account.get();
    return this.#syncedTrips().some(
      trip =>
        !was.includes(trip.id) && VISIBILITIES.some(isPublic => this.#needsFile(trip, isPublic) && !this.#fileOf(trip, isPublic))
    );
  }

  /** 沒有打開、內容也沒變的團，不用一直讀。 */
  #isSettled(trip, { openTrip, removed }) {
    const isMade = VISIBILITIES.every(isPublic => !this.#needsFile(trip, isPublic) || this.#fileOf(trip, isPublic));
    return isMade && openTrip?.id !== trip.id && !removed.length && this.#settled[trip.id] === this.#contentOf(trip);
  }

  #fileOf(trip, isPublic) {
    return this.#deps.account.get().files[fileKey(trip, isPublic)];
  }

  #pages(trip, isPublic) {
    return pagesFor(trip).filter(page => Boolean(page.isPublic) === isPublic);
  }

  #linesOf(trip, page) {
    return page.lines(this.#deps.contexts.of(trip.id));
  }

  #needsFile(trip, isPublic) {
    return this.#pages(trip, isPublic).some(page => page.isAlways || this.#linesOf(trip, page).length > 0);
  }

  #contentOf(trip) {
    return JSON.stringify([trip.me, trip.member, ...pagesFor(trip).map(page => this.#linesOf(trip, page))]);
  }

  /** 兩份同時做。其中一份沒有成功，也要等另一份做完，不然再試的時候會撞在一起。 */
  async #syncFiles(trip, removed) {
    const results = await Promise.allSettled(VISIBILITIES.map(isPublic => this.#syncFile(trip, isPublic, removed)));
    const failed = results.find(({ status }) => status === 'rejected');
    if (failed) throw failed.reason;
  }

  async #syncFile(trip, isPublic, removed) {
    const { files, sheets } = this.#deps;
    if (!this.#fileOf(trip, isPublic)) {
      if (!this.#needsFile(trip, isPublic)) return;
      await files.create(trip, isPublic);
      this.#forgetWritten(trip, isPublic);
    }
    const file = this.#fileOf(trip, isPublic);
    const tabs = await sheets.read(file);
    if (!isPublic) {
      await files.adoptTurned(privateKey(trip), file, tabs);
      await files.saveJoin(trip, file);
    }
    for (const page of this.#pages(trip, isPublic)) await this.#syncPage(trip, page, { file, tabs, removed });
    if (!isPublic) await this.#syncOverview(trip, file, tabs);
  }

  /** 新的一份是空的，全部重新寫。 */
  #forgetWritten(trip, isPublic) {
    const parts = [...this.#pages(trip, isPublic).map(page => page.part), ...(isPublic ? [] : ['overview'])];
    const keys = parts.map(part => tabKey(trip, part));
    this.#deps.account.update(({ tabs }) => ({
      tabs: Object.fromEntries(Object.entries(tabs).filter(([key]) => !keys.includes(key)))
    }));
  }

  async #syncPage(trip, page, { file, tabs, removed }) {
    const { account, tabs: writer, contexts } = this.#deps;
    const key = tabKey(trip, page.part);
    const { isLoaded, money } = contexts.of(trip.id);
    const written = await writer.sync({
      file,
      tabs,
      page: this.#describePage(trip, page, money),
      previous: account.get().tabs[key],
      removed,
      isLoaded: trip.solo || isLoaded
    });
    if (written) this.#rememberTab(key, written);
  }

  #describePage(trip, page, money) {
    const { contexts, trips } = this.#deps;
    const isMainOfSolo = trip.solo && !page.part;
    return {
      about: isMainOfSolo
        ? { id: trip.id, title: trip.title, solo: true, currencies: contexts.of(trip.id).state.currencies }
        : { id: markId(trip, page.part) },
      title: page.title,
      headers: page.headers,
      always: page.isAlways,
      check: page.isDerived,
      unit: page.unit?.(money),
      lines: () => this.#linesOf(trip, page),
      ...(page.backsUp && { bring: found => this.#bringBack(trip, page, found) }),
      ...(page === itineraryPage && {
        read: (names, rows) => trips.saveState(trip.id, { ...trips.stateOf(trip.id), plan: readItinerary(names, rows) })
      })
    };
  }

  #bringBack(trip, page, found) {
    const isExpense = page.backsUp === 'records';
    const collection = isExpense ? this.#deps.records : this.#deps.purchases;
    collection.merge(isExpense ? found.filter(record => record.date) : found, trip.id);
  }

  async #syncOverview(trip, file, tabs) {
    const { overview, account, contexts } = this.#deps;
    const key = tabKey(trip, 'overview');
    const { money } = contexts.of(trip.id);
    const describe = source => describeOverview({ title: trip.title, money }, source);
    const sheet = await overview.sync({ file, tabs, id: privateKey(trip), wasMade: Boolean(account.get().tabs[key]), describe });
    if (sheet !== null) this.#rememberTab(key, { sheet });
  }

  #rememberTab(key, written) {
    this.#deps.account.update(({ tabs }) => ({ tabs: { ...tabs, [key]: written } }));
  }

  #snapshot() {
    const { account, records, purchases } = this.#deps;
    const { removed, gone } = account.get();
    const shared = this.#syncedTrips().map(trip => [trip.title, trip.me, trip.member, this.#deps.trips.stateOf(trip.id).spends]);
    return JSON.stringify([records.all(), purchases.all(), removed, gone, shared]);
  }
}
