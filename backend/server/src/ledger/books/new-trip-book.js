import { RequestError } from '../../errors.js';
import { Day, readDay } from '../../sheets/day.js';
import { Memo } from '../../sheets/memo.js';
import { Table } from '../../sheets/table.js';
import { debtsFrom } from '../balance.js';
import { Orders } from '../orders.js';
import { readItems, writeItems } from '../settled-items.js';
import { CARD, CASH, EVERYONE, NOBODY } from '../terms.js';
import { Balance, readExtra, splitNames, writeExtra } from './new-trip-balance.js';
import { planTab, readPlan, readRides } from './new-trip-itinerary.js';
import { HEADERS, TAB } from './new-trip-layout.js';
import { TripRates } from './new-trip-rates.js';
import { writeResult } from './new-trip-result.js';
import { readSetting } from './new-trip-setting.js';
import { readWishes, WISH_TABS } from './wishes.js';

const SAME = 0.001;
const NAME_COLUMNS = [
  [TAB.EXPENSE, '誰先付'],
  [TAB.EXPENSE, '誰要一起分'],
  [TAB.PAID, '誰付'],
  [TAB.REPAY, '誰給'],
  [TAB.REPAY, '給誰']
];

const textOf = value => String(value).trim();
const isUsed = row => ['日期', '項目', '誰給', '金額'].some(header => row[header] !== undefined && row[header] !== '');
const hasAmount = row => typeof row['金額'] === 'number' && row['金額'] > 0;

/** 新的旅行的帳本：帳怎麼存在「分帳設定」、「分帳消費」這些分頁裡。 */
export class NewTripBook {
  static tabs = {
    ...Object.fromEntries(Object.values(TAB).map(tab => [tab, ''])),
    ...Object.fromEntries(WISH_TABS.map(tab => [tab, '']))
  };
  static hasFormulas = false; // 誰欠誰由程式算，寫完不用再讀一次

  #workbook;
  #bank;
  #today;
  #tables = new Map();
  #memo;

  constructor({ workbook, bank, today }) {
    this.#workbook = workbook;
    this.#memo = new Memo(workbook);
    this.#bank = bank;
    this.#today = today;
  }

  get title() {
    return this.#workbook.title;
  }

  // ----- 設定 -----

  get members() {
    return this.#setting.members;
  }

  get options() {
    const { types, methods, home, there } = this.#setting;
    const currencies = [there, home].filter(Boolean).map(({ name, unit, digits }) => ({ name, unit, digits }));
    return { types, methods, currencies };
  }

  get currencyNames() {
    return this.options.currencies.map(({ name }) => name);
  }

  get #setting() {
    return this.#memo.of('setting', () => readSetting(this.#table(TAB.SETTING)));
  }

  addMember(name) {
    this.#table(TAB.SETTING).set(this.members.length + 2, '成員', name);
  }

  renameMember(slot, name) {
    this.#table(TAB.SETTING).set(slot + 2, '成員', name);
  }

  /** 以前記過的名字一起改。名單上的名字不在這裡改。 */
  renameInRecords(old, now) {
    const change = name => (name === old ? now : name);
    NAME_COLUMNS.forEach(([tab, header]) => this.#replace(tab, header, text => text.split('、').map(change).join('、')));
    this.#replace(TAB.EXPENSE, '誰多出多少', text =>
      text
        .split('、')
        .map(part => (part.startsWith(`${old} `) ? now + part.slice(old.length) : part))
        .join('、')
    );
  }

  /** 在試算表改了項目的名稱，付款和還錢裡寫的那個名稱要一起改。renames 是 [{ date, old, now, isOrder }]。 */
  renameItems(renames) {
    for (const { date, old, now, isOrder } of renames) {
      this.#replace(TAB.REPAY, '結哪幾筆', text => {
        const items = readItems(text);
        const isHit = each => each.item === old && each.date === date;
        return items.some(isHit) ? writeItems(items.map(each => (isHit(each) ? { ...each, item: now } : each))) : text;
      });
      if (isOrder) this.#replace(TAB.PAID, '訂單', text => (text.trim() === old ? now : text));
    }
  }

  // ----- 匯率 -----

  rates() {
    return this.#rates.all(this.#today);
  }

  /** 找不到就是 0。 */
  async rateFor({ date, pay }) {
    return (await this.#rates.find(date, pay))?.rate ?? 0;
  }

  get #rates() {
    return new TripRates({ setting: this.#setting, bank: this.#bank });
  }

  // ----- 讀取 -----

  expenses() {
    return this.#memo.of('expenses', () => {
      const payments = this.#payments();
      return this.#rows(TAB.EXPENSE)
        .filter(hasAmount)
        .map(row => this.#expenseOf(row, payments));
    });
  }

  orders(expenses = this.expenses()) {
    return expenses
      .filter(({ payer, flag, extra }) => payer === EVERYONE || flag || Object.keys(extra).length)
      .filter(({ rate, payments, currency }) => rate || payments.every(payment => payment.currency === currency));
  }

  repayments() {
    return this.#rows(TAB.REPAY)
      .filter(hasAmount)
      .map(row => ({
        date: readDay(row['日期']),
        from: textOf(row['誰給']),
        to: textOf(row['給誰']),
        amount: row['金額'],
        currency: row['幣別'],
        method: textOf(row['怎麼給']),
        items: readItems(row['結哪幾筆'])
      }));
  }

  debts() {
    return debtsFrom(this.#balance().people, this.#setting);
  }

  plan() {
    const tab = planTab(this.#workbook);
    return this.#workbook.has(tab) ? readPlan(this.#table(tab)) : [];
  }

  rides() {
    return this.#workbook.has(TAB.RIDES) ? readRides(this.#table(TAB.RIDES)) : [];
  }

  wishes() {
    return readWishes(this.#workbook);
  }

  // ----- 寫入 -----

  /** 每次打開或寫入之後：自己在試算表填的那幾列補上匯率，並把「分帳結果」更新成最新的。 */
  async refresh() {
    await this.#fillRates();
    const result = this.#workbook.sheet(TAB.RESULT);
    if (result) writeResult(result, this.#balance(), this.#setting);
  }

  async addExpense(expense) {
    const found = await this.#rates.find(expense.date, expense.pay);
    const row = this.#table(TAB.EXPENSE).add({
      日期: new Day(expense.date),
      項目: expense.item,
      類別: expense.type,
      金額: expense.amount,
      幣別: expense.currency,
      付款方式: expense.pay,
      匯率: found?.rate ?? '',
      匯率來源: found?.source ?? '',
      誰先付: expense.payer || NOBODY,
      誰要一起分: expense.share.join('、'),
      誰多出多少: writeExtra(expense.extra, this.members),
      有人要多出: expense.flag,
      哪一站: expense.stop
    });
    if (expense.paid) this.addPayment(expense, expense.paid);
    return row;
  }

  removeExpense(expense) {
    this.#remove(TAB.EXPENSE, expense.date, {
      項目: expense.item,
      類別: expense.type,
      金額: expense.amount,
      幣別: expense.currency,
      付款方式: expense.pay,
      誰先付: expense.payer || NOBODY,
      誰多出多少: writeExtra(expense.extra, this.members)
    });
  }

  addPayment({ item }, { date, name, amount, currency, pay }) {
    this.#table(TAB.PAID).add({
      日期: new Day(date),
      訂單: item,
      誰付: name,
      金額: amount,
      幣別: currency,
      付款方式: pay
    });
  }

  removePayment(order, { row }) {
    this.#table(TAB.PAID).remove(row);
  }

  setStop({ row }, stop) {
    this.#table(TAB.EXPENSE).set(row, '哪一站', stop);
  }

  /** 改一個人要多出的錢，money 是 null 代表拿掉。 */
  setExtra({ row, extra }, name, money) {
    const { [name]: old, ...others } = extra;
    this.#table(TAB.EXPENSE).set(row, '誰多出多少', writeExtra(money ? { ...others, [name]: money } : others, this.members));
  }

  setFlag({ row }, flag) {
    this.#table(TAB.EXPENSE).set(row, '有人要多出', flag);
  }

  removeOrder({ row, payments }) {
    const paid = this.#table(TAB.PAID);
    payments
      .map(payment => payment.row)
      .sort((a, b) => b - a)
      .forEach(each => paid.remove(each));
    this.#table(TAB.EXPENSE).remove(row);
  }

  async addRepayment(repayment) {
    const found = await this.#rates.forRepayment(repayment);
    this.#table(TAB.REPAY).add({
      日期: new Day(repayment.date),
      誰給: repayment.from,
      給誰: repayment.to,
      金額: repayment.amount,
      幣別: repayment.currency,
      匯率: found?.rate ?? '',
      匯率來源: found?.source ?? '',
      怎麼給: repayment.method,
      結哪幾筆: writeItems(repayment.items)
    });
  }

  removeRepayment(repayment) {
    this.#remove(TAB.REPAY, repayment.date, {
      誰給: repayment.from,
      給誰: repayment.to,
      金額: repayment.amount,
      幣別: repayment.currency,
      結哪幾筆: writeItems(repayment.items)
    });
  }

  // ----- 裡面用的 -----

  #table(tab) {
    if (!this.#tables.has(tab)) {
      const sheet = this.#workbook.sheet(tab);
      if (!sheet) throw new RequestError(`試算表少了「${tab}」分頁，請把它加回來，或從「版本記錄」復原。`);
      this.#tables.set(tab, new Table(sheet, HEADERS[tab] ?? HEADERS[TAB.PLAN]));
    }
    return this.#tables.get(tab);
  }

  #rows(tab) {
    return this.#memo.of(tab, () => this.#table(tab).rows);
  }

  #replace(tab, header, change) {
    const table = this.#table(tab);
    this.#rows(tab).forEach(row => {
      const text = String(row[header]);
      const now = change(text);
      if (now !== text) table.set(row.row, header, now);
    });
  }

  #payments() {
    return this.#rows(TAB.PAID)
      .filter(hasAmount)
      .map(row => ({
        row: row.row,
        order: textOf(row['訂單']),
        date: readDay(row['日期']),
        name: textOf(row['誰付']),
        amount: row['金額'],
        currency: row['幣別'],
        pay: row['付款方式']
      }));
  }

  #expenseOf(row, payments) {
    const item = textOf(row['項目']);
    const payer = textOf(row['誰先付']);
    return {
      row: row.row,
      date: readDay(row['日期']),
      item,
      type: row['類別'],
      amount: row['金額'],
      currency: row['幣別'],
      pay: row['付款方式'],
      rate: this.#setting.there ? Number(row['匯率']) || 0 : 1,
      payer,
      share: splitNames(row['誰要一起分']),
      extra: readExtra(row['誰多出多少']) || {},
      flag: row['有人要多出'] === true,
      stop: textOf(row['哪一站']),
      payments: payer === EVERYONE ? payments.filter(({ order }) => order === item).map(({ order, ...payment }) => payment) : []
    };
  }

  #balance() {
    const rowsOf = tab => this.#rows(tab).filter(isUsed);
    return this.#memo.of(
      'balance',
      () =>
        new Balance({
          setting: this.#setting,
          orders: new Orders(this),
          rows: { expenses: rowsOf(TAB.EXPENSE), repayments: rowsOf(TAB.REPAY) },
          byRow: new Map(this.expenses().map(expense => [expense.row, expense]))
        })
    );
  }

  #remove(tab, date, wanted) {
    const table = this.#table(tab);
    const isSame = (value, want) => (typeof want === 'number' ? Math.abs(value - want) < SAME : String(value) === want);
    const row = this.#rows(tab).findLast(
      each => readDay(each['日期']) === date && Object.entries(wanted).every(([header, want]) => isSame(each[header], want))
    );
    if (!row) throw new RequestError('找不到這一筆，可能已經有人在試算表改過了。');
    table.remove(row.row);
  }

  async #fillRates() {
    for (const tab of [TAB.EXPENSE, TAB.REPAY]) {
      const table = this.#table(tab);
      for (const row of this.#rows(tab).filter(each => typeof each['金額'] === 'number' && each['匯率'] === '')) {
        const found = await this.#rates.find(readDay(row['日期']) || this.#today, row['付款方式'] === CARD ? CARD : CASH);
        if (!found) continue;
        table.set(row.row, '匯率', found.rate);
        table.set(row.row, '匯率來源', found.source);
      }
    }
  }
}
