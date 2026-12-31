import { toNumber } from '../../common/numbers.js';
import { requireValid } from './validation.js';

/** 退稅。 */
export class RefundController {
  #refunds;

  constructor({ refunds }) {
    this.#refunds = refunds;
  }

  shops(tripId) {
    return this.#refunds.shops(tripId);
  }

  expectedTotal(tripId) {
    return this.#refunds.expectedTotal(tripId);
  }

  knownStores() {
    return this.#refunds.knownStores();
  }

  lastFeeAt(store, exceptId) {
    return this.#refunds.lastFeeAt(store, exceptId);
  }

  confirmAll(tripId) {
    return this.#refunds.confirmAll(tripId);
  }

  unconfirm(tripId, key) {
    return this.#refunds.unconfirm(tripId, key);
  }

  undoReceive(tripId, key) {
    return this.#refunds.undoReceive(tripId, key);
  }

  async receive(tripId, key, amount) {
    requireValid(!toNumber(amount) && '請填收到多少。');
    await this.#refunds.receive(tripId, key, toNumber(amount));
  }
}
