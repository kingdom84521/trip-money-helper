import { CASH, PAY_METHODS } from '../../common/currency-book.js';
import { formatTyped, sumBy, toNumber } from '../../common/numbers.js';
import { missingDetails, netTotals, totalsSpent } from '../domain/expense-ledger.js';
import { createRecord, ownAmount, paidByMe, paidState, splitFingerprint, tidyRecord } from '../domain/expense-record.js';
import { purchasesAfterRecord } from '../domain/purchase-link.js';
import { isPaidByEveryone, isSameExpense } from '../domain/shared-order.js';
import { analyzeSpending } from '../domain/spending-analysis.js';
import { expectedRefund } from '../domain/tax-refund.js';
import { orderRef } from './expense-sharing.js';

const REFUND_FIELDS = ['refund', 'store', 'tax', 'low', 'fee', 'feeUnit'];

/** 我的花費：自己記的帳。要跟大家分的，交給 ExpenseSharing 放進團裡、拿回來。 */
export class ExpenseService {
  #contexts;
  #records;
  #purchases;
  #ledger;
  #account;
  #sharing;
  #createId;

  constructor({ contexts, records, purchases, ledger, account, sharing, createId }) {
    this.#contexts = contexts;
    this.#records = records;
    this.#purchases = purchases;
    this.#ledger = ledger;
    this.#account = account;
    this.#sharing = sharing;
    this.#createId = createId;
  }

  find(id) {
    return this.#records.find(id);
  }

  list(tripId) {
    return this.#contexts
      .of(tripId)
      .entries.map(entry => ({ ...entry, missing: entry.record ? missingDetails(entry.record) : [] }));
  }

  /** 總共花了多少，照付錢時的幣別分開。 */
  totals(tripId) {
    const context = this.#contexts.of(tripId);
    return netTotals(context.entries, context.money);
  }

  spentWhere(tripId, isIncluded) {
    const context = this.#contexts.of(tripId);
    return totalsSpent(context.entries.filter(isIncluded), context.money);
  }

  analyze(tripId) {
    const context = this.#contexts.of(tripId);
    return analyzeSpending(context.entries, context.money);
  }

  draft(tripId, { date, stop }) {
    const { members, money } = this.#contexts.of(tripId);
    return createRecord({ id: this.#createId(), tripId, date, stop, members, money });
  }

  /** 填的時候要顯示的數字：我付了多少、每個人分多少、可以退多少稅。 */
  preview(record) {
    const { money } = this.#contexts.of(record.trip);
    const amount = toNumber(record.amount);
    const paid = paidByMe(record, money);
    return {
      amount,
      paid,
      paidState: paidState(record, money),
      unpaid: Math.max(0, amount - paid),
      each: record.share.length ? amount / record.share.length : 0,
      own: ownAmount(record),
      refund: expectedRefund(record, money)
    };
  }

  /** 只存在自己這裡。原本已經放進團裡、內容又有變的，會先拿回來。 */
  async save(record) {
    const tidied = this.#withName(tidyRecord(record, this.#contexts.of(record.trip)));
    const before = this.#records.find(record.id);
    const kept = before ? await this.#reconcile(before, tidied) : { opened: null };
    const saved = this.#store({ ...tidied, ...kept });
    if (saved.opened && (before.stop || '') !== (saved.stop || '')) await this.#sharing.moveStop(saved);
    return this.#records.find(record.id);
  }

  /** 存起來，並且放進團裡讓大家分。 */
  async saveAndShare(record) {
    const saved = await this.save(record);
    if (saved.split && !saved.opened) await this.#sharing.share(saved);
    return this.#records.find(record.id);
  }

  async remove(id) {
    const record = this.#records.find(id);
    if (!record) return;
    const sent = await this.#finishSending(id);
    if (sent.opened) await this.#sharing.takeBack(sent);
    this.#forget(record);
  }

  /**
   * 記下拿到多少退稅，undefined 是還沒拿到。大家要分的金額會扣掉退回來的錢，所以要重新分。
   * 還沒從團裡拿回來就失敗的，當作還沒收到，才能再按一次。
   */
  async changeRefund(id, got) {
    const { got: previous, ...record } = await this.#finishSending(id);
    this.#records.save({ ...record, got });
    try {
      await this.#splitAgain(id);
    } catch (error) {
      const failed = this.#records.find(id);
      if (failed.opened) this.#records.save({ ...failed, got: previous });
      throw error;
    }
  }

  async #splitAgain(id) {
    const record = this.#records.find(id);
    const { me } = this.#contexts.of(record.trip);
    if (!record.opened || record.opened.payer !== me || record.flag) return;
    await this.#sharing.takeBack(record);
    await this.#sharing.share(this.#records.find(id));
  }

  /** 還沒有別人認領的訂單，整筆拿回來改。拿回來就先存在自己這裡，改到一半離開也不會不見。 */
  async reopenOrder(tripId, order) {
    const linked = this.#records.forTrip(tripId).find(record => record.opened && isSameExpense(order, record.opened));
    if (linked) await this.#sharing.takeBack(linked);
    else await this.#ledger.removeOrder(tripId, orderRef(order), this.#contexts.of(tripId).me);
    const draft = this.#draftFromOrder(tripId, order, linked);
    if (linked) this.#forget(linked);
    return this.save(draft);
  }

  #draftFromOrder(tripId, order, linked) {
    const { me, money } = this.#contexts.of(tripId);
    const byEveryone = isPaidByEveryone(order);
    const inOrder = payment => money.convertAt(payment.amount, payment.currency, order.currency, order.rate);
    const [only] = order.payments;
    const paid =
      order.payments.length === 1
        ? only
        : { amount: money.format(sumBy(order.payments, inOrder), order.currency), currency: order.currency };
    const hasPaid = order.payments.length > 0;
    return {
      ...this.draft(tripId, { date: order.date, stop: order.stop || '' }),
      ...Object.fromEntries(REFUND_FIELDS.filter(field => linked && field in linked).map(field => [field, linked[field]])),
      auto: false,
      split: true,
      amount: formatTyped(String(order.amount)),
      currency: order.currency,
      item: order.item,
      type: order.type,
      pay: PAY_METHODS.includes(order.pay) ? order.pay : CASH,
      share: order.share,
      flag: order.flag || Object.keys(order.extra).length > 0,
      changed: byEveryone,
      settled: !byEveryone && order.payer !== me,
      mine: hasPaid ? formatTyped(String(paid.amount)) : '',
      mineCurrency: hasPaid ? paid.currency : ''
    };
  }

  /** 沒有填買了什麼，但是選了代購，就用代購的名稱。 */
  #withName(record) {
    if (record.item || !record.bought.length) return record;
    const names = record.bought.map(({ id }) => this.#purchases.find(id)?.name).filter(Boolean);
    return { ...record, item: names.join('、') };
  }

  /** 內容有變就從團裡拿回來。回傳還在團裡的那一筆；沒有變就跟原本的一樣。 */
  async #reconcile(before, next) {
    const isSame = splitFingerprint(before) === splitFingerprint(next) && !before.leaving; // 拿回來拿到一半的，要先拿完
    if (isSame) return { opened: before.opened || null, sendId: before.sendId };
    const sent = await this.#finishSending(before.id);
    if (sent.opened) await this.#sharing.takeBack(sent);
    return { opened: null, sendId: undefined, leaving: undefined };
  }

  /** 上次送到一半、不知道有沒有記到的，先照當時的內容送完，才能再改。 */
  async #finishSending(id) {
    const record = this.#records.find(id);
    if (record.sendId) await this.#sharing.share(record);
    return this.#records.find(id);
  }

  #store(record) {
    const saved = this.#records.save(record);
    this.#updatePurchases(saved.id, saved);
    return saved;
  }

  /** 換團的帳，原本那一團的代購也要放掉，所以看全部的。 */
  #updatePurchases(recordId, record) {
    purchasesAfterRecord(this.#purchases.all(), recordId, record).forEach(purchase => this.#purchases.save(purchase));
  }

  #forget(record) {
    this.#updatePurchases(record.id, null);
    this.#records.remove(record.id);
    this.#account.update(account => ({ removed: [...account.removed, record.id] }));
  }
}
