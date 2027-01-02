import { EVERYONE, NOBODY, showMoney } from './terms.js';

const EXPENSE = '分帳消費';
const REPAYMENT = '分帳還錢';

/** 每個人在兩種幣別各算一次餘額，正的是可以收回，負的是要給別人。算不出來的記在 skipped。 */
export class BalanceSheet {
  #setting;
  #orders;
  total = 0;
  waiting = [];

  constructor({ members, setting, orders, expenses, repayments, incomplete }) {
    this.skipped = [...incomplete];
    this.#setting = setting;
    this.#orders = orders;
    this.people = Object.fromEntries(members.map(name => [name, { paid: 0, share: 0, back: 0, home: 0, there: 0 }]));
    expenses.forEach(expense => this.#addExpense(expense));
    repayments.forEach(repayment => this.#addRepayment(repayment));
  }

  #rateOf({ rate }) {
    return this.#setting.there ? rate : 1;
  }

  /** 兩種幣別各是多少，缺匯率就是 null。 */
  #both(record) {
    const { amount, currency } = record;
    const { home, there } = this.#setting;
    const rate = this.#rateOf(record);
    if (!(rate > 0)) return null;
    if (currency === home.name) return { home: amount, there: amount / rate };
    return currency === there?.name ? { home: amount * rate, there: amount } : null;
  }

  #skip(tab, { row }, why = '') {
    this.skipped.push(`${tab} 第 ${row} 列${why}`);
  }

  /** 每個人分擔幾分之幾。說好多出的人先多出，剩下的平分。多出的超過總金額就是 null。 */
  #partsOf(expense) {
    const { amount, currency, share, extra } = expense;
    const { there } = this.#setting;
    const rate = this.#rateOf(expense);
    const moreOf = name => {
      const more = extra[name];
      if (!more) return 0;
      if (more.currency === currency) return more.amount;
      return more.currency === there?.name ? more.amount * rate : more.amount / rate;
    };
    const each = (amount - Object.keys(extra).reduce((sum, name) => sum + moreOf(name), 0)) / share.length;
    return each < 0 ? null : share.map(name => [name, (each + moreOf(name)) / amount]);
  }

  #addExpense(expense) {
    const { payer } = expense;
    const money = this.#both(expense);
    const parts = money && this.#partsOf(expense);
    if (!parts) return this.#skip(EXPENSE, expense);
    const left = this.#orders.left(expense);
    const small = this.#orders.tiny(expense);
    if (left < -small) return this.#skip(EXPENSE, expense, '（付的錢超過總金額）');
    if (this.#orders.isOpen(expense)) return this.#wait(expense, left, small);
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
        ? expense.payments.map(payment => [payment.name, this.#orders.inOrder(expense, payment) / expense.amount])
        : [[payer, 1]];
    payments.forEach(([name, part]) => {
      const person = this.people[name];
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

  #addRepayment(repayment) {
    const money = this.#both(repayment);
    if (!money) return this.#skip(REPAYMENT, repayment);
    const [from, to] = [repayment.from, repayment.to].map(name => this.people[name]);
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
