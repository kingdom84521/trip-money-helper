import { RequestError } from '../errors.js';
import { cleanAmount, cleanText, pick } from './input.js';
import { EVERYONE } from './terms.js';

const ROUNDING = 0.6;
const SAME = 0.001;

/** 開放訂單：錢還沒付完，或是還有人要多出的消費。這裡算還差多少、能不能分攤。 */
export class Orders {
  #ledger;

  constructor(ledger) {
    this.#ledger = ledger;
  }

  get #home() {
    return this.#ledger.options.currencies.at(-1);
  }

  /** 換成跟這筆的「金額」一樣的幣別。 */
  inOrder(order, { amount, currency }) {
    if (currency === order.currency) return amount;
    if (!(order.rate > 0)) throw new RequestError('現在查不到匯率，請先用跟總金額一樣的幣別。');
    return currency === this.#ledger.options.currencies[0].name ? amount * order.rate : amount / order.rate;
  }

  left(order) {
    if (order.payer !== EVERYONE) return 0;
    return order.amount - order.payments.reduce((sum, payment) => sum + this.inOrder(order, payment), 0);
  }

  /** 換算的零頭，比這個小就當作沒有。 */
  tiny(order) {
    const small = ROUNDING / 10 ** this.#home.digits;
    return order.currency === this.#home.name || !(order.rate > 0) ? small : small / order.rate;
  }

  isOpen(order) {
    return order.flag || this.left(order) > this.tiny(order);
  }

  /** 還不能分攤的消費。回傳一個判斷的函式。 */
  waiting(expenses) {
    const open = new Map(this.#ledger.orders(expenses).map(order => [order.row, this.isOpen(order)]));
    return order => open.get(order.row) ?? (!order.payer || order.payer === EVERYONE || order.flag);
  }

  find(ref, list = this.#ledger.orders()) {
    const isSame = order => order.item === ref.item && order.date === ref.date && Math.abs(order.amount - ref.amount) < SAME;
    const order = list.find(each => each.row === ref.row && isSame(each)) || list.find(isSame);
    if (!order) throw new RequestError('找不到這筆，可能已經有人改過了，請重新整理。');
    return order;
  }

  /** 開一筆等大家認領的。自己其實已經付滿的話，就是普通的消費。回傳要寫進帳本的內容。 */
  async open(expense, { by, paid }) {
    const names = this.#ledger.members;
    const payer = pick(cleanText(by, 40), names);
    const order = { ...expense, rate: await this.#ledger.rateFor(expense), payer: EVERYONE, payments: [] };
    const first = paid && {
      name: payer,
      amount: cleanAmount(paid.amount),
      currency: pick(cleanText(paid.currency, 20), this.#ledger.currencyNames),
      pay: expense.pay,
      date: expense.date
    };
    if (first) order.payments.push(first);
    const left = this.left(order);
    if (left < -this.tiny(order)) throw new RequestError('你付的錢超過總金額了。');
    if (left <= this.tiny(order)) return { ...expense, payer };
    if (this.#ledger.orders().some(other => other.payer === EVERYONE && other.item === expense.item))
      throw new RequestError(`已經有一筆「${expense.item}」了，請換一個名稱。`);
    return { ...expense, payer: EVERYONE, paid: first };
  }
}
