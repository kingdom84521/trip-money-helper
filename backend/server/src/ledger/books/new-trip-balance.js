import { EVERYONE, NOBODY, showMoney } from '../terms.js';
import { TAB } from './new-trip-layout.js';

const EXTRA = /^(.+?)\s+([\d,]+(?:\.\d+)?)\s*([^\s\d]+)$/;

export const splitNames = text => [
  ...new Set(
    String(text)
      .split(/[、,，]/)
      .map(name => name.trim())
      .filter(Boolean)
  )
];

/** 「小明 3000 日圓、小華 500 台幣」變成 { 小明: { amount: 3000, currency: '日圓' }, ... }，看不懂就是 null。 */
export function readExtra(text) {
  const parts = String(text)
    .split('、')
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => EXTRA.exec(part));
  if (parts.includes(null)) return null;
  return Object.fromEntries(
    parts.map(([, name, amount, currency]) => [name, { amount: Number(amount.replaceAll(',', '')), currency }])
  );
}

export const writeExtra = (extra, members) =>
  members
    .filter(name => extra[name])
    .map(name => `${name} ${extra[name].amount} ${extra[name].currency}`)
    .join('、');

/** 每個人在兩種幣別各算一次餘額，正的是可以收回，負的是要給別人。資料不完整的列記在 skipped。 */
export class Balance {
  #setting;
  #orders;
  total = 0;
  skipped = [];
  waiting = [];

  /** rows 是 { expenses, repayments }，還沒整理過的列；byRow 是第幾列對到哪一筆整理過的消費。 */
  constructor({ setting, orders, rows, byRow }) {
    this.#setting = setting;
    this.#orders = orders;
    this.people = Object.fromEntries(
      setting.members.filter(Boolean).map(name => [name, { paid: 0, share: 0, back: 0, home: 0, there: 0 }])
    );
    rows.expenses.forEach(row => this.#addExpense(row, byRow.get(row.row)));
    rows.repayments.forEach(row => this.#addRepayment(row));
  }

  #rateOf(row) {
    return this.#setting.there ? row['匯率'] : 1;
  }

  /** 兩種幣別各是多少，缺金額或匯率就是 null。 */
  #both(row) {
    const { home, there } = this.#setting;
    const [amount, rate] = [row['金額'], this.#rateOf(row)];
    if (typeof amount !== 'number' || !(amount > 0) || !(rate > 0)) return null;
    if (row['幣別'] === home.name) return { home: amount, there: amount / rate };
    return row['幣別'] === there?.name ? { home: amount * rate, there: amount } : null;
  }

  #skip(tab, row, why = '') {
    this.skipped.push(`${tab} 第 ${row.row} 列${why}`);
  }

  /** 每個人分擔幾分之幾。說好多出的人先多出，剩下的平分。資料對不起來就是 null。 */
  #partsOf(row) {
    const { home, there } = this.#setting;
    const share = splitNames(row['誰要一起分']);
    const extra = readExtra(row['誰多出多少']);
    const currencies = [home.name, there?.name];
    const isReadable =
      extra &&
      share.length &&
      share.every(name => this.people[name]) &&
      Object.entries(extra).every(([name, { currency }]) => share.includes(name) && currencies.includes(currency));
    if (!isReadable) return null;
    const rate = this.#rateOf(row);
    const moreOf = name => {
      if (!extra[name]) return 0;
      const { amount, currency } = extra[name];
      if (currency === row['幣別']) return amount;
      return currency === there?.name ? amount * rate : amount / rate;
    };
    const each = (row['金額'] - Object.keys(extra).reduce((sum, name) => sum + moreOf(name), 0)) / share.length;
    return each < 0 ? null : share.map(name => [name, (each + moreOf(name)) / row['金額']]);
  }

  #addExpense(row, order) {
    const money = this.#both(row);
    const payer = String(row['誰先付']).trim();
    const isKnown = [NOBODY, EVERYONE].includes(payer) || this.people[payer];
    const parts = money && isKnown && this.#partsOf(row);
    if (!parts) return this.#skip(TAB.EXPENSE, row);
    const left = this.#orders.left(order);
    const small = this.#orders.tiny(order);
    if (left < -small) return this.#skip(TAB.EXPENSE, row, '（付的錢超過總金額）');
    if (this.#orders.isOpen(order)) return this.#wait(order, left, small);
    this.total += money.home;
    parts.forEach(([name, part]) => {
      const person = this.people[name];
      person.share += money.home * part;
      if (payer === NOBODY) person.paid += money.home * part;
      else this.#move(person, money, -part);
    });
    if (payer === NOBODY) return;
    const payments =
      payer === EVERYONE
        ? order.payments.map(payment => [payment.name, this.#orders.inOrder(order, payment) / order.amount])
        : [[payer, 1]];
    payments.forEach(([name, part]) => {
      const person = this.people[name];
      if (!person) return;
      person.paid += money.home * part;
      this.#move(person, money, part);
    });
  }

  #wait(order, left, small) {
    const { home, there } = this.#setting;
    const notes = [
      left > small && `還差 ${showMoney(left, order.currency === home.name ? home : there)}`,
      order.flag && '多出待認領'
    ];
    this.waiting.push(`${order.item}（${notes.filter(Boolean).join('，')}）`);
  }

  #addRepayment(row) {
    const money = this.#both(row);
    const from = this.people[String(row['誰給']).trim()];
    const to = this.people[String(row['給誰']).trim()];
    if (!money || !from || !to || from === to) return this.#skip(TAB.REPAY, row);
    from.back += money.home;
    to.back -= money.home;
    this.#move(from, money, 1);
    this.#move(to, money, -1);
  }

  #move(person, money, part) {
    person.home += money.home * part;
    person.there += money.there * part;
  }
}
