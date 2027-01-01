import { RequestError } from '../../errors.js';
import { Day, readDay } from '../../sheets/day.js';
import { Memo } from '../../sheets/memo.js';
import { readItems, writeItems } from '../settled-items.js';
import { CARD, CASH, EVERYONE, NOBODY } from '../terms.js';
import { readOsakaPlan, readOsakaRides } from './osaka-itinerary.js';
import { BANK, EXPENSE, HOME, LOCAL, MEMBER_COUNT, METHODS, PAID, PLAN, REPAY, SETTLE, TYPES } from './osaka-layout.js';
import { readWishes, WISH_TABS } from './wishes.js';

const SAME = 0.01;
const TINY_RATE = 1e-6;
const isNumber = value => typeof value === 'number';

/** 大阪京都那一份試算表的帳本。誰欠誰由試算表的公式計算，所以寫完要再讀一次才知道結果。 */
export class OsakaBook {
  static tabs = {
    [EXPENSE.TAB]: '',
    [PAID.TAB]: '',
    [SETTLE.TAB]: '',
    [BANK.TAB]: BANK.AREA,
    [PLAN.TAB]: '',
    [PLAN.RIDES]: '',
    ...Object.fromEntries(WISH_TABS.map(tab => [tab, '']))
  };
  static hasFormulas = true;

  #workbook;
  #today;
  #memo;

  constructor({ workbook, today }) {
    this.#workbook = workbook;
    this.#today = today;
    this.#memo = new Memo(workbook);
  }

  get title() {
    return this.#workbook.title;
  }

  get members() {
    return Array.from({ length: MEMBER_COUNT }, (_, slot) =>
      String(this.#sheet(SETTLE.TAB).value(SETTLE.FIRST_ROW + slot, SETTLE.NAME))
    );
  }

  get options() {
    return { types: TYPES, methods: METHODS, currencies: [LOCAL, HOME] };
  }

  get currencyNames() {
    return [LOCAL.name, HOME.name];
  }

  addMember(name) {
    const slot = this.members.indexOf('');
    if (slot < 0) throw new RequestError(`這一團最多 ${MEMBER_COUNT} 個人，已經滿了。`);
    this.renameMember(slot, name);
  }

  renameMember(slot, name) {
    this.#sheet(SETTLE.TAB).write(SETTLE.FIRST_ROW + slot, SETTLE.NAME, [name]);
  }

  /** 誰要一起分是照位置打勾的，不用改。 */
  renameInRecords(old, now) {
    this.#replace(EXPENSE, EXPENSE.PAYER, old, now);
    this.#replace(PAID, PAID.NAME, old, now);
    this.#replace(REPAY, REPAY.FROM, old, now);
    this.#replace(REPAY, REPAY.TO, old, now);
  }

  renameItems(renames) {
    renames.filter(({ isOrder }) => isOrder).forEach(({ old, now }) => this.#replace(PAID, PAID.ORDER, old, now));
  }

  // ----- 匯率：試算表上面那兩格，和「計算」分頁裡台灣銀行每天的牌告 -----

  rates() {
    const at = row => Number(this.#sheet(SETTLE.TAB).value(row, SETTLE.RATE)) || 0;
    return {
      rates: { 現金: at(SETTLE.CASH_ROW), 刷卡: at(SETTLE.CARD_ROW) },
      rateNames: { 現金: '台銀現金賣出', 刷卡: '台銀即期賣出' }
    };
  }

  /** 刷日圓用即期賣出；付現金，或是把台幣換算成日圓，都用現金賣出。假日用前一個營業日。 */
  rateFor({ date, currency, pay }) {
    if (currency === LOCAL.name && pay === CARD) return this.#bankRate(date, BANK.CARD);
    return this.#ownCashRate() || this.#bankRate(date, BANK.CASH);
  }

  /** 上面那格現金匯率可以改成自己換錢的匯率。跟台灣銀行最新的牌告不一樣，就是改過了。 */
  #ownCashRate() {
    const now = this.rates().rates[CASH];
    return now > 0 && Math.abs(now - this.#bankRate(this.#today, BANK.CASH)) > TINY_RATE ? now : 0;
  }

  #bankRate(date, column) {
    const sheet = this.#sheet(BANK.TAB);
    const days = Array.from({ length: Math.max(0, sheet.lastRow - BANK.FIRST_ROW + 1) }, (_, i) => BANK.FIRST_ROW + i)
      .map(row => ({ date: readDay(sheet.value(row, BANK.DATE)), rate: sheet.value(row, column) }))
      .filter(day => day.date && day.date <= date && day.rate > 0);
    return days.at(-1)?.rate ?? 0;
  }

  // ----- 讀取 -----

  expenses() {
    return this.#memo.of('expenses', () => {
      const names = this.members;
      const payments = this.#payments(names);
      return this.#rowsWithAmount(EXPENSE).map(row => this.#expenseOf(row, names, payments));
    });
  }

  orders(expenses = this.expenses()) {
    return expenses.filter(({ payer, flag, extra, rate }) => rate && (payer === EVERYONE || flag || Object.keys(extra).length));
  }

  repayments() {
    return this.#rowsWithAmount(REPAY).map(row => {
      const at = column => this.#sheet(REPAY.TAB).value(row, column);
      return {
        date: readDay(at(REPAY.DATE)),
        from: String(at(REPAY.FROM)),
        to: String(at(REPAY.TO)),
        amount: at(REPAY.AMOUNT),
        currency: at(REPAY.CURRENCY),
        method: String(at(REPAY.METHOD)),
        items: readItems(at(REPAY.ITEMS))
      };
    });
  }

  debts() {
    const sheet = this.#sheet(SETTLE.TAB);
    return Array.from({ length: SETTLE.LAST_ROW - SETTLE.FIRST_ROW + 1 }, (_, i) => SETTLE.FIRST_ROW + i)
      .map(row => [SETTLE.FROM, SETTLE.TO, SETTLE.HOME, SETTLE.LOCAL].map(column => sheet.value(row, column)))
      .filter(([from, to, home]) => from && to && isNumber(home))
      .map(([from, to, home, local]) => ({
        from: String(from),
        to: String(to),
        amounts: { [LOCAL.name]: Number(local) || 0, [HOME.name]: home }
      }));
  }

  plan() {
    return readOsakaPlan(this.#workbook.sheet(PLAN.TAB));
  }

  rides() {
    return readOsakaRides(this.#workbook.sheet(PLAN.RIDES));
  }

  wishes() {
    return readWishes(this.#workbook);
  }

  // ----- 寫入 -----

  /** 自己在試算表填的那幾列，原本由試算表的程式補齊，這裡也補一次，才不用等它。 */
  refresh() {
    this.#fillShares();
    this.#fillRates(EXPENSE);
    this.#fillRates(REPAY);
  }

  addExpense(expense) {
    const sheet = this.#sheet(EXPENSE.TAB);
    const row = this.#emptyRow(EXPENSE, [EXPENSE.DATE, EXPENSE.ITEM, EXPENSE.AMOUNT, EXPENSE.PAYER]);
    const { date, item, type, amount, currency, pay, payer, share, flag, stop, paid } = expense;
    const rate = this.rateFor(expense) || '';
    sheet.write(row, EXPENSE.DATE, [new Day(date), item, type, amount, currency, pay, rate]);
    sheet.write(row, EXPENSE.PAYER, [payer || NOBODY, ...this.members.map(name => Boolean(name) && share.includes(name))]);
    sheet.write(row, EXPENSE.EXTRA, this.#extraCells(expense));
    sheet.write(row, EXPENSE.FLAG, [flag]);
    sheet.write(row, EXPENSE.STOP, [stop]);
    if (paid) this.addPayment(expense, paid);
    return row;
  }

  removeExpense(expense) {
    const sheet = this.#sheet(EXPENSE.TAB);
    const row = this.#lastMatch(EXPENSE, expense.date, [
      [EXPENSE.ITEM, expense.item],
      [EXPENSE.TYPE, expense.type],
      [EXPENSE.AMOUNT, expense.amount],
      [EXPENSE.CURRENCY, expense.currency],
      [EXPENSE.PAY, expense.pay],
      [EXPENSE.PAYER, expense.payer || NOBODY],
      ...this.#extraCells(expense).map((content, i) => [EXPENSE.EXTRA + i, content])
    ]);
    this.#clearExpense(sheet, row);
  }

  addPayment({ item }, { date, name, amount, currency, pay }) {
    const row = this.#emptyRow(PAID, [PAID.ORDER, PAID.NAME, PAID.AMOUNT]);
    this.#sheet(PAID.TAB).write(row, PAID.DATE, [new Day(date), item, name, amount, currency, pay]);
  }

  removePayment(order, { row }) {
    this.#sheet(PAID.TAB).clear(row, PAID.DATE, PAID.PAY);
  }

  setStop({ row }, stop) {
    this.#sheet(EXPENSE.TAB).write(row, EXPENSE.STOP, [stop]);
  }

  setExtra({ row }, name, money) {
    const column = EXPENSE.EXTRA + this.members.indexOf(name) * 2;
    this.#sheet(EXPENSE.TAB).write(row, column, money ? [money.amount, money.currency] : ['', '']);
  }

  setFlag({ row }, flag) {
    this.#sheet(EXPENSE.TAB).write(row, EXPENSE.FLAG, [flag]);
  }

  removeOrder(order) {
    order.payments.forEach(payment => this.removePayment(order, payment));
    this.#clearExpense(this.#sheet(EXPENSE.TAB), order.row);
  }

  addRepayment({ date, from, to, amount, currency, method, items, settles, rate }) {
    const sheet = this.#sheet(REPAY.TAB);
    const row = this.#emptyRow(REPAY, [REPAY.DATE, REPAY.FROM, REPAY.TO, REPAY.AMOUNT]);
    const settled = settles?.amounts[LOCAL.name] > 0 && settles.amounts[HOME.name] / settles.amounts[LOCAL.name];
    const usedRate = settled || rate || this.rateFor({ date, currency: HOME.name, pay: CASH }) || '';
    sheet.write(row, REPAY.DATE, [new Day(date), from, to, amount, currency, usedRate]);
    sheet.write(row, REPAY.METHOD, [method, writeItems(items)]);
  }

  removeRepayment({ date, from, to, amount, currency, items }) {
    const sheet = this.#sheet(REPAY.TAB);
    const row = this.#lastMatch(REPAY, date, [
      [REPAY.FROM, from],
      [REPAY.TO, to],
      [REPAY.AMOUNT, amount],
      [REPAY.CURRENCY, currency],
      [REPAY.ITEMS, writeItems(items)]
    ]);
    sheet.clear(row, REPAY.DATE, REPAY.RATE);
    sheet.clear(row, REPAY.METHOD, 2); // 怎麼給和結哪幾筆
  }

  // ----- 裡面用的 -----

  #sheet(tab) {
    const sheet = this.#workbook.sheet(tab);
    if (!sheet) throw new RequestError(`試算表少了「${tab}」分頁，請把它加回來，或從「版本記錄」復原。`);
    return sheet;
  }

  #rowsOf({ TAB, FIRST_ROW }) {
    const { rowCount } = this.#sheet(TAB);
    return Array.from({ length: Math.max(0, rowCount - FIRST_ROW + 1) }, (_, i) => FIRST_ROW + i);
  }

  #rowsWithAmount(area) {
    const sheet = this.#sheet(area.TAB);
    return this.#rowsOf(area).filter(row => isNumber(sheet.value(row, area.AMOUNT)) && sheet.value(row, area.AMOUNT) > 0);
  }

  #replace(area, column, old, now) {
    const sheet = this.#sheet(area.TAB);
    this.#rowsOf(area)
      .filter(row => String(sheet.value(row, column)) === old)
      .forEach(row => sheet.write(row, column, [now]));
  }

  #payments(names) {
    const sheet = this.#sheet(PAID.TAB);
    return this.#rowsWithAmount(PAID)
      .map(row => ({
        row,
        order: String(sheet.value(row, PAID.ORDER)),
        date: readDay(sheet.value(row, PAID.DATE)),
        name: String(sheet.value(row, PAID.NAME)),
        amount: sheet.value(row, PAID.AMOUNT),
        currency: sheet.value(row, PAID.CURRENCY),
        pay: sheet.value(row, PAID.PAY)
      }))
      .filter(({ name }) => names.includes(name));
  }

  #expenseOf(row, names, payments) {
    const at = column => this.#sheet(EXPENSE.TAB).value(row, column);
    const item = String(at(EXPENSE.ITEM));
    const payer = String(at(EXPENSE.PAYER));
    const extra = names
      .map((name, i) => [name, { amount: at(EXPENSE.EXTRA + i * 2), currency: at(EXPENSE.EXTRA + i * 2 + 1) }])
      .filter(([, money]) => money.amount > 0 && money.currency);
    return {
      row,
      date: readDay(at(EXPENSE.DATE)),
      item,
      type: at(EXPENSE.TYPE),
      amount: at(EXPENSE.AMOUNT),
      currency: at(EXPENSE.CURRENCY),
      pay: at(EXPENSE.PAY),
      rate: Number(at(EXPENSE.RATE)) || 0,
      payer,
      share: names.filter((name, i) => name && at(EXPENSE.MEMBER + i) === true),
      extra: Object.fromEntries(extra),
      flag: at(EXPENSE.FLAG) === true,
      stop: String(at(EXPENSE.STOP)),
      payments: payer === EVERYONE ? payments.filter(({ order }) => order === item).map(({ order, ...payment }) => payment) : []
    };
  }

  #extraCells({ extra }) {
    return this.members.flatMap(name => (extra[name] ? [extra[name].amount, extra[name].currency] : ['', '']));
  }

  #clearExpense(sheet, row) {
    sheet.clear(row, EXPENSE.DATE, EXPENSE.RATE);
    sheet.write(row, EXPENSE.PAYER, ['', ...new Array(MEMBER_COUNT).fill(false)]);
    sheet.clear(row, EXPENSE.EXTRA, MEMBER_COUNT * 2);
    sheet.write(row, EXPENSE.FLAG, [false]);
    sheet.clear(row, EXPENSE.REMARK, EXPENSE.STOP - EXPENSE.REMARK + 1); // 備註、證據、哪一站
  }

  /** 沒有匯率就是還沒補齊的。沒有勾任何人，就是大家一起分。 */
  #fillShares() {
    const sheet = this.#sheet(EXPENSE.TAB);
    const everyone = new Array(MEMBER_COUNT).fill(true);
    this.#rowsWithAmount(EXPENSE)
      .filter(row => sheet.value(row, EXPENSE.RATE) === '')
      .filter(row => everyone.every((_, i) => sheet.value(row, EXPENSE.MEMBER + i) !== true))
      .forEach(row => sheet.write(row, EXPENSE.MEMBER, everyone));
  }

  #fillRates(area) {
    const sheet = this.#sheet(area.TAB);
    this.#rowsWithAmount(area)
      .filter(row => sheet.value(row, area.RATE) === '')
      .forEach(row => {
        const date = readDay(sheet.value(row, area.DATE)) || this.#today;
        const [currency, pay] = area === EXPENSE ? [area.CURRENCY, area.PAY].map(c => sheet.value(row, c)) : [HOME.name, CASH];
        const rate = this.rateFor({ date, currency, pay });
        if (rate) sheet.write(row, area.RATE, [rate]);
      });
  }

  #emptyRow(area, columns) {
    const sheet = this.#sheet(area.TAB);
    const row = this.#rowsOf(area).find(each => columns.every(column => sheet.value(each, column) === ''));
    if (!row) throw new RequestError('試算表的列用完了，請跟管理試算表的人說。');
    return row;
  }

  #lastMatch(area, date, conditions) {
    const sheet = this.#sheet(area.TAB);
    const isSame = (value, want) => (isNumber(want) ? Math.abs(value - want) < SAME : String(value) === want);
    const row = this.#rowsOf(area).findLast(
      each =>
        readDay(sheet.value(each, area.DATE)) === date &&
        conditions.every(([column, want]) => isSame(sheet.value(each, column), want))
    );
    if (!row) throw new RequestError('找不到這一筆，可能已經有人在試算表改過了。');
    return row;
  }
}
