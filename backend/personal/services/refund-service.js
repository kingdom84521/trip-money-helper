import { sumBy } from '../../common/numbers.js';
import { distributeRefund, isAwaitingRefund, refundShops, RefundState } from '../domain/tax-refund.js';

/** 退稅：同一家店同一天算在一起。 */
export class RefundService {
  #contexts;
  #records;
  #expenses;

  constructor({ contexts, records, expenses }) {
    this.#contexts = contexts;
    this.#records = records;
    this.#expenses = expenses;
  }

  shops(tripId) {
    const { records, money } = this.#contexts.of(tripId);
    return refundShops(records, money);
  }

  /** 還拿得到、但是還沒拿到的，預計總共多少。 */
  expectedTotal(tripId) {
    return sumBy(this.shops(tripId).filter(isAwaitingRefund), shop => shop.refund);
  }

  /** 海關一次確認當天所有的。 */
  confirmAll(tripId) {
    this.shops(tripId)
      .filter(shop => shop.state === RefundState.AWAITING_CUSTOMS)
      .forEach(shop => shop.list.forEach(record => this.#records.save({ ...record, customs: true })));
  }

  unconfirm(tripId, key) {
    this.#shop(tripId, key).list.forEach(record => this.#records.save({ ...record, customs: false }));
  }

  /** 照每一筆預計的金額，分配實際收到的錢。一起分的也會重新算。 */
  async receive(tripId, key, amount) {
    const { list } = this.#shop(tripId, key);
    const { money } = this.#contexts.of(tripId);
    distributeRefund(list, amount, money).forEach(record => this.#records.save(record));
    await this.#expenses.shareAgain(list.map(({ id }) => id));
  }

  async undoReceive(tripId, key) {
    const { list } = this.#shop(tripId, key);
    list.forEach(({ got, ...record }) => this.#records.save(record));
    await this.#expenses.shareAgain(list.map(({ id }) => id));
  }

  /** 同一家店用上次的手續費。 */
  lastFeeAt(store, exceptId) {
    const last = this.#records.all().find(record => record.id !== exceptId && record.store === store.trim() && record.fee);
    return last && { fee: last.fee, feeUnit: last.feeUnit };
  }

  knownStores() {
    return [
      ...new Set(
        this.#records
          .all()
          .map(record => record.store)
          .filter(Boolean)
      )
    ];
  }

  #shop(tripId, key) {
    return this.shops(tripId).find(shop => shop.key === key);
  }
}
