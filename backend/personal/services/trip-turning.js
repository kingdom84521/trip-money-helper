import { ApiError, ErrorKind } from '../../common/api-error.js';
import { privateKey } from './sync/file-keys.js';

const LEGACY_PARTS = ['', 'buy', 'plan'];
const MOVED_PARTS = ['', 'buy'];

/** 把「只有我」的團換成一起的團。 */
export class TripTurning {
  #trips;
  #contexts;
  #records;
  #purchases;
  #marks;
  #account;

  constructor({ trips, contexts, records, purchases, marks, account }) {
    this.#trips = trips;
    this.#contexts = contexts;
    this.#records = records;
    this.#purchases = purchases;
    this.#marks = marks;
    this.#account = account;
  }

  /** 「只有我」的團變成一起的團，紀錄全部搬過去。 */
  turn(fromId, toId) {
    const from = this.#contexts.of(fromId);
    const names = this.#contexts.of(toId).money.names;
    if (from.money.names.some(name => !names.includes(name)))
      throw new ApiError(ErrorKind.REJECTED, `試算表的「分帳設定」要選跟這一團一樣的幣別：${from.money.names.join('、')}。`);
    this.#records.moveTrip(fromId, toId);
    this.#purchases.moveTrip(fromId, toId);
    this.#marks.moveTrip(fromId, toId);
    this.#moveFiles(from.trip, this.#trips.find(toId));
    this.#trips.remove(fromId);
    this.#trips.update({ ...this.#trips.find(toId), local: false });
  }

  #moveFiles(from, to) {
    const { files } = this.#account.get();
    if (!files[from.id]) return;
    this.#account.update(account => {
      const { [from.id]: file, ...otherFiles } = account.files;
      const keyOf = (trip, part) => [trip.id, part].filter(Boolean).join(':');
      const oldKeys = LEGACY_PARTS.map(part => keyOf(from, part));
      const kept = Object.entries(account.tabs).filter(([key]) => !oldKeys.includes(key));
      const moved = MOVED_PARTS.filter(part => account.tabs[keyOf(from, part)]).map(part => [
        keyOf(to, part),
        account.tabs[keyOf(from, part)]
      ]);
      return {
        files: { ...otherFiles, [privateKey(to)]: file },
        turned: { ...account.turned, [from.id]: privateKey(to) },
        tabs: Object.fromEntries([...kept, ...moved])
      };
    });
  }
}
