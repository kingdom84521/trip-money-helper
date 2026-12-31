import { toNumber } from '../../common/numbers.js';
import { FeeRule } from '../domain/purchase-accounts.js';
import { requireValid } from './validation.js';

/** 跟每個委託人收的錢。 */
export class BuyerController {
  #buyers;
  #clock;

  constructor({ buyers, clock }) {
    this.#buyers = buyers;
    this.#clock = clock;
  }

  totals(tripId) {
    return this.#buyers.totals(tripId);
  }

  account(tripId, who) {
    return this.#buyers.account(tripId, who);
  }

  cost(purchase) {
    return this.#buyers.cost(purchase);
  }

  reopenAccount(tripId, who) {
    return this.#buyers.reopenAccount(tripId, who);
  }

  feeRule(tripId, who) {
    return this.#buyers.feeRule(tripId, who);
  }

  previewFee(rule) {
    return this.#buyers.previewFee(rule);
  }

  statement(tripId, who) {
    return this.#buyers.statement(tripId, who);
  }

  saveFeeRule(rule) {
    requireValid(
      rule.how === FeeRule.PERCENT && !toNumber(rule.pct) && '請填幾 %。',
      rule.how === FeeRule.EACH && !toNumber(rule.each) && '請填每件收多少。'
    );
    this.#buyers.saveFeeRule(rule);
  }

  settleAccount(tripId, who) {
    this.#buyers.settleAccount(tripId, who, this.#clock.today());
  }
}
