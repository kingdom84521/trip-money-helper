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

  summary(tripId) {
    return this.#debts.summary(tripId);
  }

  waitingOrders(tripId) {
    return this.#debts.waitingOrders(tripId);
  }

  closedOrders(tripId) {
    return this.#debts.closedOrders(tripId);
  }

  order(tripId, ref) {
    return this.#debts.order(tripId, ref);
  }

  methods(tripId) {
    return this.#debts.methods(tripId);
  }

  previewRepayment(repayment) {
    return this.#debts.previewRepayment(repayment);
  }

  convertRepayment(repayment, currency) {
    return this.#debts.convertRepayment(repayment, currency);
  }

  undoPayment(tripId, order, payment) {
    return this.#debts.undoPayment(tripId, order, payment);
  }

  undoExtra(tripId, order) {
    return this.#debts.undoExtra(tripId, order);
  }

  dropExtra(tripId, order) {
    return this.#debts.dropExtra(tripId, order);
  }

  undoRepayment(tripId, repayment) {
    return this.#debts.undoRepayment(tripId, repayment);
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
