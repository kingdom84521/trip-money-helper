import { toNumber } from '../../common/numbers.js';
import { PaidState } from '../domain/expense-ledger.js';
import { splitFingerprint, tidyRecord, validateRecord, validateSplit } from '../domain/expense-record.js';
import { requireValid, TOO_EARLY } from './validation.js';

/** 我的花費。 */
export class ExpenseController {
  #expenses;
  #itinerary;
  #contexts;
  #clock;

  constructor({ expenses, itinerary, contexts, clock }) {
    this.#expenses = expenses;
    this.#itinerary = itinerary;
    this.#contexts = contexts;
    this.#clock = clock;
  }

  list(tripId) {
    return this.#expenses.list(tripId);
  }

  find(id) {
    return this.#expenses.find(id);
  }

  totals(tripId) {
    return this.#expenses.totals(tripId);
  }

  totalsOn(tripId, date) {
    return this.#expenses.spentWhere(tripId, entry => entry.date === date);
  }

  totalsAt(tripId, { date, stop }) {
    return this.#expenses.spentWhere(tripId, entry => entry.date === date && entry.stop === stop);
  }

  analyze(tripId) {
    return this.#expenses.analyze(tripId);
  }

  /** 新的一筆，日期和在哪一站跟著現在走。 */
  draft(tripId, { date = this.#clock.today(), stop } = {}) {
    return this.#expenses.draft(tripId, { date, stop: stop ?? this.#itinerary.currentStop(tripId, date) });
  }

  /** 拿出來修改。「我付了多少」有沒有改過，看當初是不是全付。 */
  edit(id) {
    const record = this.#expenses.find(id);
    return { bought: [], ...record, changed: record.paid !== PaidState.FULL };
  }

  /** 內容一樣的新的一筆，給復原之後再記用。 */
  copy(record) {
    const { sendId, ...content } = record;
    return { ...content, id: this.draft(record.trip).id, opened: null };
  }

  /** 還沒開始填的，日期和地點跟著時間更新。 */
  follow(record) {
    const isStarted = !record.auto || toNumber(record.amount) || record.item.trim();
    if (isStarted) return record;
    const date = this.#clock.today();
    return { ...record, date, stop: this.#itinerary.currentStop(record.trip, date) };
  }

  /** 改了日期之後在哪一站。改回原本的日期，就是原本那一站。 */
  changeDate(record, date) {
    const saved = this.#expenses.find(record.id);
    const stop =
      saved?.date === date && saved.trip === record.trip ? saved.stop || '' : this.#itinerary.currentStop(record.trip, date);
    return { ...record, date, stop, auto: false };
  }

  /** 記錯團。換過去之後，那一團沒有的幣別、類別和人要重選。 */
  changeTrip(record, tripId) {
    const { money, me, members, state } = this.#contexts.of(tripId);
    const keep = (value, list, fallback) => (list.includes(value) ? value : fallback);
    const moved = {
      ...record,
      trip: tripId,
      rate: 0,
      out: money.local,
      share: record.split ? [...members] : [me].filter(Boolean),
      split: record.split && members.length > 0,
      currency: keep(record.currency, money.names, money.local),
      mineCurrency: keep(record.mineCurrency, money.names, ''),
      type: keep(record.type, state.types, ''),
      bought: []
    };
    return this.changeDate(moved, record.date);
  }

  preview(record) {
    return this.#expenses.preview(record);
  }

  /** 按下去會發生什麼事：只留在自己這裡，還是要放進團裡。 */
  mustShare(record) {
    const tidied = tidyRecord(record, this.#contexts.of(record.trip));
    const saved = this.#expenses.find(record.id);
    const isUnchanged = saved?.opened && !saved.leaving && splitFingerprint(saved) === splitFingerprint(tidied);
    return tidied.split && !isUnchanged;
  }

  async save(record) {
    requireValid(validateRecord(record), this.#isTooEarly(record) && TOO_EARLY);
    return this.#expenses.save(record);
  }

  async saveAndShare(record) {
    const { money } = this.#contexts.of(record.trip);
    requireValid(validateRecord(record), validateSplit(record, money), this.#isTooEarly(record) && TOO_EARLY);
    return this.#expenses.saveAndShare(record);
  }

  remove(id) {
    return this.#expenses.remove(id);
  }

  reopenOrder(tripId, order) {
    return this.#expenses.reopenOrder(tripId, order);
  }

  /** 最晚可以選哪一天。解除時間限制時沒有限制。 */
  latestDate(record) {
    if (this.#clock.isUnlocked) return '';
    const today = this.#clock.today();
    return record.date > today ? record.date : today;
  }

  /** 還沒到那天。以前就記好的，日期沒有改就還可以存。 */
  #isTooEarly({ id, date }) {
    return !this.#clock.isOpen(date) && this.#expenses.find(id)?.date !== date;
  }
}
