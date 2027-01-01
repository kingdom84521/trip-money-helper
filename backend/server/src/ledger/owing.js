import { RequestError } from '../errors.js';
import { CASH, EVERYONE } from './terms.js';

const byDateThenRow = (a, b) => a.date.localeCompare(b.date) || a.row - b.row;
const sumOf = (list, valueOf) => list.reduce((sum, each) => sum + valueOf(each), 0);

/** 每一筆消費誰還欠誰多少，以及還錢的時候結掉哪幾筆。 */
export class Owing {
  #book;
  #orders;

  constructor(book, orders) {
    this.#book = book;
    this.#orders = orders;
  }

  get #home() {
    return this.#book.options.currencies.at(-1);
  }

  /** 還沒分攤的不算。每一行是一筆消費裡，一個人要給另一個人的。 */
  lines(expenses = this.#book.expenses()) {
    const isWaiting = this.#orders.waiting(expenses);
    const lines = expenses
      .filter(expense => expense.date && !isWaiting(expense))
      .sort(byDateThenRow)
      .flatMap(expense => this.#linesOf(expense));
    this.#payPicked(lines);
    this.#payOldest(lines);
    return lines.map(({ small, ...line }) => ({ ...line, left: line.left > small ? line.left : 0 }));
  }

  /** 選了哪幾筆要結。回傳要寫進帳本的 { amount, items, rate }，和剛好結清的項目名稱 done。 */
  async settle(repayment, refs) {
    if (!refs.length) return { ...repayment, items: [], done: [] };
    const isHome = repayment.currency === this.#home.name;
    const { digits } = this.#book.options.currencies.find(({ name }) => name === repayment.currency);
    const small = 0.5 / 10 ** digits;
    const picked = this.#pick(repayment, refs);
    const inHome = line => (line.currency === this.#home.name ? line.left : line.left * line.rate);
    const inLocal = line => (line.currency === this.#home.name ? line.left / line.rate : line.left);
    const [need, other] = isHome ? [inHome, inLocal] : [inLocal, inHome];
    const total = sumOf(picked, need);
    // 畫面上的數字是四捨五入的
    const isAll = !repayment.settles && Math.abs(total - repayment.amount) <= small * 1.01;
    const amount = isAll ? total : repayment.amount;
    let rest = amount;
    let value = 0;
    const [items, done] = [[], []];
    for (const line of picked) {
      const wanted = need(line);
      const part = rest >= wanted - small ? 1 : Math.max(0, rest) / wanted;
      if (part <= 0) continue;
      rest = Math.max(0, rest - wanted * part);
      value += other(line) * part;
      items.push({
        date: line.date,
        item: line.item,
        amount: Math.round(line.left * part * 100) / 100,
        currency: line.currency
      });
      if (part === 1) done.push(line.item);
    }
    const rate = await this.#mixedRate({ ...repayment, amount }, { rest: rest > small ? rest : 0, value, isHome });
    return { ...repayment, amount, items, done, ...(rate && { rate }) };
  }

  /** 每一筆用自己那天的匯率，合起來的匯率寫在這筆還錢上。不用寫就是 0。 */
  async #mixedRate({ amount, date, settles }, { rest, value, isHome }) {
    const { currencies } = this.#book.options;
    if (currencies.length < 2 || settles) return 0;
    if (!rest) return isHome ? amount / value : value / amount;
    const now = await this.#book.rateFor({ date, currency: currencies[0].name, pay: CASH });
    if (!now) return 0;
    return isHome ? amount / (value + rest / now) : (value + rest * now) / amount;
  }

  #pick({ from, to }, refs) {
    const lines = this.lines().filter(line => line.from === from && line.to === to && line.left > 0);
    return refs.map(ref => {
      const isSame = line => line.item === ref.item && line.date === ref.date;
      const line = lines.find(each => each.row === ref.row && isSame(each)) || lines.find(isSame);
      if (!line) throw new RequestError(`「${ref.item}」已經結清或改過了，請重新整理。`);
      return line;
    });
  }

  #linesOf(expense) {
    const { row, item, date, currency, rate } = expense;
    return this.#debtsOf(expense).map(({ from, to, amount }) => ({
      row,
      item,
      date,
      currency,
      rate,
      from,
      to,
      due: amount,
      left: amount,
      small: this.#orders.tiny(expense)
    }));
  }

  #debtsOf(expense) {
    const names = this.#book.members.filter(Boolean);
    const isKnown = expense.payer === EVERYONE || names.includes(expense.payer);
    if (!(expense.rate > 0) || !expense.share.length || !isKnown) return [];
    const net = {};
    const add = (name, amount) => {
      net[name] = (net[name] || 0) + amount;
    };
    const more = Object.entries(expense.extra).map(([name, money]) => [name, this.#orders.inOrder(expense, money)]);
    const each = (expense.amount - sumOf(more, ([, amount]) => amount)) / expense.share.length;
    expense.share.forEach(name => add(name, -each));
    more.forEach(([name, amount]) => add(name, -amount));
    if (expense.payer === EVERYONE)
      expense.payments.forEach(payment => add(payment.name, this.#orders.inOrder(expense, payment)));
    else add(expense.payer, expense.amount);
    const small = this.#orders.tiny(expense);
    const takers = Object.keys(net).filter(name => net[name] > small);
    const all = sumOf(takers, name => net[name]);
    return Object.keys(net)
      .filter(name => net[name] < -small)
      .flatMap(from => takers.map(to => ({ from, to, amount: (-net[from] * net[to]) / all })));
  }

  /** 還錢的時候有選哪幾筆的，先扣那幾筆。 */
  #payPicked(lines) {
    for (const { from, to, items } of this.#book.repayments())
      for (const { item, date, amount } of items) {
        let money = amount;
        lines
          .filter(line => line.from === from && line.to === to && line.item === item && line.date === date)
          .forEach(line => {
            const part = Math.min(money, line.left);
            line.left -= part;
            money -= part;
          });
      }
  }

  /** 每一筆加起來比總欠款多，代表有沒選哪一筆的還錢，從最舊的開始扣。 */
  #payOldest(lines) {
    const debts = this.#book.debts();
    const valueOf = line => (line.currency === this.#home.name ? line.left : line.left * line.rate);
    for (const name of this.#book.members.filter(Boolean)) {
      const mine = lines.filter(line => line.from === name);
      const owed = sumOf(
        debts.filter(debt => debt.from === name),
        debt => debt.amounts[this.#home.name]
      );
      let over = sumOf(mine, valueOf) - owed;
      for (const line of mine.filter(({ left }) => left > 0)) {
        const value = valueOf(line);
        const part = Math.min(over, value);
        if (part <= 0) break;
        line.left *= 1 - part / value;
        over -= part;
      }
    }
  }
}
