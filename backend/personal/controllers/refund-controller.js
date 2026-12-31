import { toNumber } from '../../common/numbers.js';
import { requireValid } from './validation.js';

/** 退稅。 */
export class RefundController {
  #refunds;

  constructor({ refunds }) {
    this.#refunds = refunds;
  }

  /** 沒有要檢查的，直接用 RefundService。 */
  get query() {
    return this.#refunds;
  }

  async receive(tripId, key, amount) {
    requireValid(!toNumber(amount) && '請填收到多少。');
    await this.#refunds.receive(tripId, key, toNumber(amount));
  }
}
