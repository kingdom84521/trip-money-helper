import { ApiError, ErrorKind } from '../../common/api-error.js';
import { CASH, PAY_METHODS } from '../../common/currency-book.js';
import { formatTyped, sumBy, toNumber } from '../../common/numbers.js';
import { missingDetails, netTotals, PaidState, totalsSpent } from '../domain/expense-ledger.js';
import { createRecord, ownAmount, paidByMe, paidState, splitFingerprint, tidyRecord } from '../domain/expense-record.js';
import { purchasesAfterRecord } from '../domain/purchase-link.js';
import { findSame, isPaidByEveryone, isSameExpense } from '../domain/shared-order.js';
import { analyzeSpending } from '../domain/spending-analysis.js';
import { expectedRefund } from '../domain/tax-refund.js';

const REFUND_FIELDS = ['refund', 'store', 'tax', 'low', 'fee', 'feeUnit'];
const orderRef = ({ row, item, date, amount }) => ({ row, item, date, amount });

/** 我的花費：自己記的帳，以及把它放進團裡、拿回來。 */
export class ExpenseService {
  #contexts;
  #records;
  #purchases;
  #ledger;
  #account;
  #createId;

  constructor({ contexts, records, purchases, ledger, account, createId }) {
    this.#contexts = contexts;
    this.#records = records;
    this.#purchases = purchases;
    this.#ledger = ledger;
    this.#account = account;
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
    if (saved.opened && (before.stop || '') !== (saved.stop || '')) await this.#moveStop(saved);
    return this.#records.find(record.id);
  }

  /** 存起來，並且放進團裡讓大家分。 */
  async saveAndShare(record) {
    const saved = await this.save(record);
    if (saved.split && !saved.opened) await this.#share(saved);
    return this.#records.find(record.id);
  }

  async remove(id) {
    const record = this.#records.find(id);
    if (!record) return;
    if (record.sendId) await this.#share(record);
    const { opened } = this.#records.find(id);
    if (opened) await this.#takeBack(this.#records.find(id));
    this.#forget(record);
  }

  /** 拿到退稅以後，團裡要分的金額也要扣掉退回來的錢。 */
  async shareAgain(ids) {
    for (const id of ids) {
      const record = this.#records.find(id);
      const { me } = this.#contexts.of(record.trip);
      if (!record.opened || record.opened.payer !== me || record.flag) continue;
      await this.#takeBack(record);
      await this.#share(this.#records.find(id));
    }
  }

  /** 還沒有別人認領的訂單，整筆拿回來改。拿回來就先存在自己這裡，改到一半離開也不會不見。 */
  async reopenOrder(tripId, order) {
    const { me } = this.#contexts.of(tripId);
    await this.#ledger.removeOrder(tripId, orderRef(order), me);
    const linked = this.#records.forTrip(tripId).find(record => record.opened && isSameExpense(order, record.opened));
    if (linked) this.#forget(linked);
    return this.save(this.#draftFromOrder(tripId, order, linked));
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
    if (splitFingerprint(before) === splitFingerprint(next)) return { opened: before.opened || null, sendId: before.sendId };
    if (before.sendId) await this.#share(before);
    const { opened } = this.#records.find(before.id);
    if (opened) await this.#takeBack(this.#records.find(before.id));
    return { opened: null, sendId: undefined };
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

  /**
   * 放進團裡。已經收到退稅的，大家要分的金額先扣掉。
   * sendId 是送到一半的記號：上次斷線、不知道有沒有記到的，用同一個代號再送一次，團裡只會記一次。
   */
  async #share(record) {
    const { trip, me, money } = this.#contexts.of(record.trip);
    const isOpen = record.paid !== PaidState.FULL && !record.settled;
    const amount = toNumber(record.amount) - (isOpen ? 0 : this.#receivedRefund(record, money));
    const expense = {
      amount,
      currency: record.currency,
      item: record.item,
      type: record.type,
      pay: record.pay,
      date: record.date,
      payer: isOpen || record.settled ? '' : me,
      share: record.share,
      open: isOpen,
      paid:
        record.paid === PaidState.PART
          ? { amount: toNumber(record.mine), currency: record.mineCurrency || record.currency }
          : null,
      by: me,
      flag: record.flag,
      stop: record.stop || '',
      extra: {}
    };
    const sending = this.#records.save({ ...record, sendId: record.sendId || this.#createId() });
    const result = await this.#ledger.saveExpense(trip.id, sending.sendId, expense);
    const sent = !result.open && isOpen ? { ...expense, payer: me } : expense; // 填一部分，但其實付滿了
    const { sendId, ...done } = sending;
    this.#records.save({
      ...done,
      opened: { trip: trip.id, item: record.item, date: record.date, amount, payer: sent.payer, open: result.open, sent }
    });
  }

  #receivedRefund(record, money) {
    if (!record.got) return 0;
    return record.currency === money.local ? record.got : record.got * money.rateFor(record);
  }

  async #takeBack(record) {
    const { opened } = record;
    const context = this.#contexts.of(opened.trip);
    if (!context) throw new ApiError(ErrorKind.REJECTED, '這支手機找不到那一團，請先加入。');
    const order = findSame(context.orders, opened);
    if (order) await this.#ledger.removeOrder(opened.trip, orderRef(order), context.me);
    else await this.#ledger.undoExpense(opened.trip, opened.sent);
    this.#records.save({ ...record, opened: null });
  }

  /** 只改在哪一站花的，不用重新分攤。 */
  async #moveStop({ opened, stop }) {
    const context = this.#contexts.of(opened.trip);
    if (context)
      await this.#ledger.setStop(
        opened.trip,
        { item: opened.item, date: opened.date, amount: opened.amount },
        { stop: stop || '', me: context.me }
      );
  }
}
