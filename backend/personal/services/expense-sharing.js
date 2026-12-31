import { ApiError, ErrorKind } from '../../common/api-error.js';
import { toNumber } from '../../common/numbers.js';
import { PaidState } from '../domain/expense-ledger.js';
import { findSame, isSameExpense } from '../domain/shared-order.js';

export const orderRef = ({ row, item, date, amount }) => ({ row, item, date, amount });

/** 把自己的一筆帳放進團裡讓大家分，或是從團裡拿回來。 */
export class ExpenseSharing {
  #contexts;
  #records;
  #ledger;
  #createId;

  constructor({ contexts, records, ledger, createId }) {
    this.#contexts = contexts;
    this.#records = records;
    this.#ledger = ledger;
    this.#createId = createId;
  }

  /**
   * 放進團裡。已經收到退稅的，大家要分的金額先扣掉。
   * sendId 是送到一半的記號：上次斷線、不知道有沒有記到的，用同一個代號再送一次，團裡只會記一次。
   */
  async share(record) {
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

  /**
   * 從團裡拿回來。leaving 是拿到一半的記號：上次斷線、不知道有沒有拿掉的，先看團裡還有沒有。
   * 沒有這個記號卻找不到，就是有人在試算表改過，要照實說，不能當作拿掉了。
   */
  async takeBack(record) {
    const { opened } = record;
    const context = this.#contexts.of(opened.trip);
    if (!context) throw new ApiError(ErrorKind.REJECTED, '這支手機找不到那一團，請先加入。');
    const { leaving, ...kept } = record;
    if (!leaving || (await this.#isStillThere(opened))) await this.#removeFromTrip(kept, context.me);
    this.#records.save({ ...kept, opened: null });
  }

  async #isStillThere(opened) {
    await this.#ledger.load(opened.trip);
    const { orders, sharedExpenses } = this.#contexts.of(opened.trip);
    return [...orders, ...sharedExpenses].some(order => isSameExpense(order, opened));
  }

  async #removeFromTrip(record, me) {
    const { opened } = record;
    const order = findSame(this.#contexts.of(opened.trip).orders, opened);
    this.#records.save({ ...record, leaving: true });
    try {
      if (order) await this.#ledger.removeOrder(opened.trip, orderRef(order), me);
      else await this.#ledger.undoExpense(opened.trip, opened.sent);
    } catch (error) {
      if (error.kind === ErrorKind.REJECTED) this.#records.save(record); // 團裡說不行，就是還在
      throw error;
    }
  }

  /** 只改在哪一站花的，不用重新分攤。 */
  async moveStop({ opened, stop }) {
    const context = this.#contexts.of(opened.trip);
    if (context)
      await this.#ledger.setStop(
        opened.trip,
        { item: opened.item, date: opened.date, amount: opened.amount },
        { stop: stop || '', me: context.me }
      );
  }
}
