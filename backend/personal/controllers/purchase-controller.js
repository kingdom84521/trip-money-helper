import { toNumber } from '../../common/numbers.js';
import { PurchaseKind, tidyPurchase, validatePurchase } from '../domain/purchase.js';
import { requireValid } from './validation.js';

/** 代購：要買的東西和運費。 */
export class PurchaseController {
  #purchases;

  constructor({ purchases }) {
    this.#purchases = purchases;
  }

  find(id) {
    return this.#purchases.find(id);
  }

  items(tripId) {
    return this.#purchases.items(tripId);
  }

  /** 記帳的時候可以選的。 */
  choices(tripId, where) {
    return this.#purchases.choices(tripId, where);
  }

  shippingFees(tripId) {
    return this.#purchases.shippingFees(tripId);
  }

  draft(tripId, known) {
    return this.#purchases.draft(tripId, known);
  }

  draftFee(tripId) {
    return this.#purchases.draftFee(tripId);
  }

  remove(id) {
    return this.#purchases.remove(id);
  }

  setSoldOut(id, index, soldOut) {
    return this.#purchases.setSoldOut(id, index, soldOut);
  }

  choose(id, index) {
    return this.#purchases.choose(id, index);
  }

  markUnbought(id) {
    return this.#purchases.markUnbought(id);
  }

  restore(purchase) {
    return this.#purchases.restore(purchase);
  }

  /** 填到一半時的修改，還沒有存。 */
  get editing() {
    return this.#purchases.editing;
  }

  save(purchase) {
    if (purchase.kind === PurchaseKind.ITEM) requireValid(validatePurchase(tidyPurchase(purchase)));
    else requireValid(!purchase.name.trim() && '請填什麼運費。', !toNumber(purchase.amount) && '請填運費多少錢。');
    return this.#purchases.save(purchase);
  }
}
