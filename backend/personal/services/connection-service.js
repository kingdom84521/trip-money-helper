import { ApiError, ErrorKind } from '../../common/api-error.js';
import { publicKey } from './sync/file-keys.js';

const NOT_READY = '試算表沒有建好，請再按一次。';
const NAME_LENGTH = 20;
const NOT_IN_NAMES = /[、=+@]/g;
const DEFAULT_NAME = '開團的人';

/** Google 上的名字可能有帳本不能用的字。 */
const nameFrom = text => String(text).replace(NOT_IN_NAMES, ' ').trim().slice(0, NAME_LENGTH).trim() || DEFAULT_NAME;

/** 範本選單裡的寫法，例如「日圓（JPY）」。在國內旅行只有一種錢，兩格都填一樣的。 */
function currencyLabels(currencies) {
  const labels = currencies.map(({ name, code }) => `${name}（${code}）`);
  return [labels[0], labels.at(-1)];
}

/** 需要先連好 Google 才能做的事。做到一半失敗，就恢復原本的樣子。 */
export class ConnectionService {
  #deps;

  /** deps 是 { accounts, account, grants, trips, members, turning, sync, files, photos, locks } */
  constructor(deps) {
    this.#deps = deps;
  }

  /** 連接，並且把自己的記帳存到自己的試算表，以前的團也帶回來。openTrip 是正在看的團。 */
  async connect(openTrip) {
    await this.#deps.accounts.authorize();
    await this.#bringBack(openTrip);
  }

  /** 整頁去 Google 允許之後回來。 */
  async finish(answer) {
    await this.#deps.accounts.accept(answer);
    await this.#bringBack();
  }

  /** 選了存在 Google，開團的時候就把試算表連好、分頁都建好。沒有連好就當作還沒開。 */
  async createSolo(title, currency) {
    const { accounts, trips, sync } = this.#deps;
    if (!accounts.isConnected) return trips.createSolo(title, currency);
    await accounts.authorize();
    await sync.waitUntilIdle();
    const trip = trips.createSolo(title, currency);
    if (await sync.sync(trip)) return trip;
    trips.remove(trip.id); // 建到一半的分頁，下次同步時刪掉
    throw this.#failure();
  }

  /** 「只有我」的團變成一起的團：同一份公開的試算表變成大家共用的，只有自己看得到的紀錄留在私人的那一份。 */
  async invite(tripId) {
    const { accounts, account, grants, trips, members, turning, sync, locks } = this.#deps;
    await accounts.authorize();
    await sync.waitUntilIdle();
    const solo = trips.find(tripId);
    if (!(await sync.sync(solo))) throw this.#failure();
    const { grant, files, name } = account.get();
    const currencies = currencyLabels(trips.currenciesOf(tripId));
    const link = await grants.createGroup({ grant, sheet: files[publicKey(solo)], currencies });
    const { id } = await trips.join(link);
    await locks.moveTrip(tripId, id);
    await members.join(id, { name: nameFrom(name) });
    await sync.waitUntilIdle();
    turning.turn(tripId, id);
    const trip = trips.find(id);
    sync.sync(trip); // 在背後把團的連結存到自己的試算表，換手機才帶得回來
    return trip;
  }

  /** 在背後換新的權限。沒有成功會寫在「我的試算表」。 */
  async renewIfExpiring() {
    try {
      await this.#deps.accounts.renewIfExpiring();
    } catch (error) {
      this.#deps.sync.reportFailure(error.message);
    }
  }

  /** 清空這台裝置以前，先看是不是全部都存到試算表了。 */
  async isEverythingSaved(openTrip) {
    const { account, trips, sync, photos } = this.#deps;
    await sync.waitUntilIdle();
    const hasPhoneOnly = !account.isConnected || trips.list().some(trip => !trip.solo && !trip.me);
    const isSynced = await sync.sync(openTrip);
    sync.dismissFailure();
    return isSynced && !hasPhoneOnly && !photos.hasWaiting();
  }

  async #bringBack(openTrip) {
    const { trips, files, sync } = this.#deps;
    await sync.waitUntilIdle();
    if (!trips.list().length) files.forgetList(); // 還沒有團就再找一次
    if (!(await sync.sync(openTrip))) throw this.#failure();
  }

  #failure() {
    return new ApiError(ErrorKind.UNAVAILABLE, this.#deps.sync.error || NOT_READY);
  }
}
