import { ApiError, ErrorKind } from '../../common/api-error.js';

const NOT_READY = '試算表沒有建好，請再按一次。';

/** 需要先連好 Google 才能做的事。做到一半失敗，就恢復原本的樣子。 */
export class ConnectionService {
  #account;
  #accounts;
  #trips;
  #turning;
  #sync;
  #files;
  #photos;

  constructor({ accounts, account, trips, turning, sync, files, photos }) {
    this.#accounts = accounts;
    this.#account = account;
    this.#trips = trips;
    this.#turning = turning;
    this.#sync = sync;
    this.#files = files;
    this.#photos = photos;
  }

  /** 連接，並且把這一團的私人記帳存到自己的試算表。沒有給哪一團就是把以前的團帶回來。 */
  async connect(tripId) {
    await this.#accounts.authorize();
    await this.#sync.waitUntilIdle();
    if (!this.#trips.list().length) this.#files.forgetList(); // 還沒有團就再找一次
    const trip = tripId && this.#trips.find(tripId);
    if (trip) this.#trips.setLocal(tripId, false);
    if (await this.#sync.sync(trip)) return;
    if (trip) this.#trips.setLocal(tripId, trip.local);
    throw this.#failure();
  }

  /** 開團的時候就把試算表連好、分頁都建好。沒有連好就當作還沒開。 */
  async createSolo(title, currency) {
    await this.#accounts.authorize();
    await this.#sync.waitUntilIdle();
    const trip = this.#trips.createSolo(title, currency);
    if (await this.#sync.sync(trip)) return trip;
    this.#trips.remove(trip.id); // 建到一半的分頁，下次同步時刪掉
    throw this.#failure();
  }

  /** 「只有我」的團裝好 Apps Script 之後，變成一起的團。 */
  async turnShared(fromId, link) {
    await this.#accounts.authorize();
    const wasJoined = this.#trips.has(link.id);
    const trip = await this.#trips.join(link);
    await this.#sync.waitUntilIdle();
    try {
      this.#turning.turn(fromId, trip.id);
    } catch (error) {
      if (!wasJoined) this.#trips.forget(trip.id); // 以前就加入的不能弄丟
      throw error;
    }
    return this.#trips.find(trip.id);
  }

  /** 記東西的時候順便更新快過期的權限，不會打斷正在做的事。 */
  async renewIfExpiring(openTrip) {
    if (!this.#accounts.isExpiring) return;
    try {
      await this.#accounts.renew();
      await this.#sync.sync(openTrip);
    } catch (error) {
      this.#sync.reportFailure(error.message);
    }
  }

  /** 清空這台裝置以前，先看是不是全部都存到試算表了。 */
  async isEverythingSaved(openTrip) {
    await this.#sync.waitUntilIdle();
    const hasPhoneOnly =
      !this.#account.isConnected ||
      this.#trips.list().some(trip => trip.local === true || trip.local === 'ask' || (!trip.solo && !trip.me));
    const isSynced = await this.#sync.sync(openTrip);
    this.#sync.dismissFailure();
    return isSynced && !hasPhoneOnly && !this.#photos.hasWaiting();
  }

  #failure() {
    return new ApiError(ErrorKind.UNAVAILABLE, this.#sync.error || NOT_READY);
  }
}
