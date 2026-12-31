import { toNumber } from '../../common/numbers.js';
import { requireValid, TOO_EARLY } from './validation.js';

/** 一起的團的分帳。 */
export class DebtController {
  #debts;
  #clock;

  constructor({ debts, clock }) {
    this.#debts = debts;
    this.#clock = clock;
  }

  /** 沒有要檢查的，直接用 DebtService。 */
  get query() {
    return this.#debts;
  }

  draftRepayment(tripId, to) {
    return this.#debts.draftRepayment(tripId, to, this.#clock.today());
  }

  async claimPayment(tripId, order, payment) {
    requireValid(!toNumber(payment.amount) && '請填你付了多少。');
    await this.#debts.claimPayment(tripId, order, { ...payment, date: this.#clock.today() });
  }

  async claimExtra(tripId, order, extra) {
    requireValid(!toNumber(extra.amount) && '請填你多出多少。');
    await this.#debts.claimExtra(tripId, order, extra);
  }

  async saveRepayment(repayment) {
    requireValid(
      !toNumber(repayment.amount) && '請先填金額。',
      !this.#debts.methodOf(repayment) && '請寫下用什麼方式給。',
      !repayment.date && '請選哪一天。',
      !this.#clock.isOpen(repayment.date) && TOO_EARLY
    );
    return this.#debts.saveRepayment(repayment);
  }
}
