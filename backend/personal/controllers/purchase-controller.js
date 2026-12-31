import { toNumber } from '../../common/numbers.js';
import { FeeRule } from '../domain/purchase-accounts.js';
import { PurchaseKind, tidyPurchase, validatePurchase } from '../domain/purchase.js';
import { requireValid } from './validation.js';

/** 代購。 */
export class PurchaseController {
  #purchases;
  #clock;

  constructor({ purchases, clock }) {
    this.#purchases = purchases;
    this.#clock = clock;
  }

  /** 沒有要檢查的，直接用 PurchaseService。 */
  get query() {
    return this.#purchases;
  }

  save(purchase) {
    if (purchase.kind === PurchaseKind.ITEM) requireValid(validatePurchase(tidyPurchase(purchase)));
    else requireValid(!purchase.name.trim() && '請填什麼運費。', !toNumber(purchase.amount) && '請填運費多少錢。');
    return this.#purchases.save(purchase);
  }

  saveFeeRule(rule) {
    requireValid(
      rule.how === FeeRule.PERCENT && !toNumber(rule.pct) && '請填幾 %。',
      rule.how === FeeRule.EACH && !toNumber(rule.each) && '請填每件收多少。'
    );
    this.#purchases.saveFeeRule(rule);
  }

  settleAccount(tripId, who) {
    this.#purchases.settleAccount(tripId, who, this.#clock.today());
  }
}
