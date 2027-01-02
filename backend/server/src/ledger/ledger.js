import { RequestError } from '../errors.js';
import { Expense, Member, Payment, Repayment, Settlement, Share } from '../models/records.js';
import { BankDay, Debt, PlanDay, Ride, Setting, Wish } from '../models/sources.js';
import { BalanceSheet } from './balance-sheet.js';
import { debtsFrom } from './debts.js';
import { Orders } from './orders.js';
import { CASH, EVERYONE, NOBODY } from './terms.js';

const SAME = 0.01;
const WITH_DETAILS = { populate: ['payer', 'askedBy', 'shares.member', 'payments.member'] };
const nameOf = member => member?.name ?? '';
const isSame = (a, b) => (typeof b === 'number' ? Math.abs(a - b) < SAME : a === b);
const isSameRecord = (record, wanted) => Object.entries(wanted).every(([name, value]) => isSame(record[name], value));
const byId = (a, b) => a.id - b.id;

function isSameExtra(a, b) {
  const names = Object.keys(b);
  return names.length === Object.keys(a).length && names.every(name => a[name] && isSameRecord(a[name], b[name]));
}

const isSameItems = (a, b) => a.length === b.length && a.every((item, i) => isSameRecord(item, b[i]));

function toExtra(shares) {
  const more = shares.filter(({ extra }) => extra !== null);
  return Object.fromEntries(
    more.map(({ member, extra, extraCurrency }) => [member.name, { amount: extra, currency: extraCurrency }])
  );
}

/** 網站和規則看的樣子：名字直接寫出來，row 是在看得到的分頁第幾列。 */
function describeExpense(expense, isDomestic) {
  const { place, date, item, type, amount, currency, pay, rate, payer, settling, flag, stop } = expense;
  const shares = expense.shares.getItems().sort(byId);
  return {
    row: place,
    date,
    item,
    type,
    amount,
    currency,
    pay,
    rate: isDomestic ? 1 : (rate ?? 0),
    payer: payer ? payer.name : settling,
    share: shares.map(({ member }) => member.name),
    extra: toExtra(shares),
    flag,
    stop,
    payments: expense.payments
      .getItems()
      .sort(byId)
      .map(each => ({
        row: each.place,
        date: each.date,
        name: each.member.name,
        amount: each.amount,
        currency: each.currency,
        pay: each.pay
      }))
  };
}

const describeRepayment = repayment => ({
  date: repayment.date,
  from: repayment.from.name,
  to: repayment.to.name,
  amount: repayment.amount,
  currency: repayment.currency,
  method: repayment.method,
  items: repayment.settlements
    .getItems()
    .sort(byId)
    .map(({ date, item, amount, currency }) => ({ date, item, amount, currency }))
});

/**
 * 一趟旅行的帳。讀寫都透過 ORM 的 Model，不知道資料其實放在試算表。
 * 每次存完都重新整理一次，讀到的一定是存好的樣子。
 */
export class Ledger {
  #em;
  #createRates;
  #today;
  #records = {};
  #shown = {};
  #rates;
  #setting;

  /** createRates 是 { setting, bankDays, today } => 匯率怎麼找。 */
  constructor({ em, title, today, createRates }) {
    this.#em = em;
    this.title = title;
    this.#today = today;
    this.#createRates = createRates;
  }

  async load() {
    const em = this.#em;
    const [setting] = await em.find(Setting, {});
    this.#setting = setting;
    this.#rates = this.#createRates({ setting, bankDays: await em.find(BankDay, {}), today: this.#today });
    await this.#reload();
    return this;
  }

  async #reload() {
    const em = this.#em;
    em.clear();
    this.#records = {
      members: await em.find(Member, {}),
      expenses: await em.find(Expense, {}, WITH_DETAILS),
      repayments: await em.find(Repayment, {}, { populate: ['from', 'to', 'settlements'] })
    };
    const { expenses, repayments } = this.#records;
    expenses.sort((a, b) => a.place - b.place);
    repayments.sort((a, b) => a.place - b.place);
    this.#shown = {
      expenses: expenses.map(expense => describeExpense(expense, !this.#setting.there)),
      repayments: repayments.map(describeRepayment),
      debts: await em.find(Debt, {}),
      plan: await em.find(PlanDay, {}),
      rides: await em.find(Ride, {}),
      wishes: await em.find(Wish, {})
    };
  }

  async #save() {
    await this.#em.flush();
    await this.#reload();
  }

  // ----- 名單和設定 -----

  get members() {
    return this.people.map(({ name }) => name);
  }

  /** 每個成員的 Model。 */
  get people() {
    return this.#records.members;
  }

  get options() {
    const { types, methods, home, there } = this.#setting;
    const currencies = [there, home].filter(Boolean).map(({ name, unit, digits }) => ({ name, unit, digits }));
    return { types, methods, currencies };
  }

  get currencyNames() {
    return this.options.currencies.map(({ name }) => name);
  }

  async addMember({ name, tag }) {
    this.#em.create(Member, { name, tag });
    await this.#save();
  }

  /** 別的地方存的是代號，所以以前記過的會一起變。 */
  async renameMember(person, { name, formerNames }) {
    Object.assign(person, { name, formerNames });
    await this.#save();
  }

  #member(name) {
    return this.people.find(each => each.name === name) ?? null;
  }

  // ----- 匯率 -----

  rates() {
    return this.#rates.all(this.#today);
  }

  /** 找不到就是 0。 */
  async rateFor(expense) {
    return (await this.#rates.find(expense))?.rate ?? 0;
  }

  // ----- 讀取 -----

  expenses() {
    return this.#shown.expenses;
  }

  /** 大家要一起付，或是有人要多出的消費。 */
  orders(expenses = this.expenses()) {
    return expenses
      .filter(({ payer, flag, extra }) => payer === EVERYONE || flag || Object.keys(extra).length)
      .filter(({ rate, payments, currency }) => rate || payments.every(payment => payment.currency === currency));
  }

  repayments() {
    return this.#shown.repayments;
  }

  /** 試算表自己算好的就用它的，這樣大家在試算表和手機看到的才會一樣。 */
  debts() {
    const { hasOwnDebts } = this.#setting;
    if (hasOwnDebts) return this.#shown.debts.map(({ from, to, amounts }) => ({ from, to, amounts }));
    return debtsFrom(this.balance().people, this.#setting);
  }

  /** 每個人付了多少、該分擔多少。 */
  balance() {
    return new BalanceSheet({
      members: this.members,
      setting: this.#setting,
      orders: new Orders(this),
      expenses: this.expenses(),
      repayments: this.#records.repayments.map(({ place, rate }, i) => ({ ...this.repayments()[i], row: place, rate }))
    });
  }

  get currencies() {
    return { home: this.#setting.home, there: this.#setting.there };
  }

  plan() {
    return this.#shown.plan.map(({ date, steps }) => ({ date, steps }));
  }

  rides() {
    return this.#shown.rides.map(({ id, ...ride }) => ride);
  }

  wishes() {
    return this.#shown.wishes.map(({ name, city, map }) => ({ name, city, map }));
  }

  /** 誰說這筆有人要多出，只有他可以改成沒有。 */
  askerOf(order) {
    const { askedBy, payer } = this.#expense(order);
    return nameOf(askedBy) || nameOf(payer);
  }

  // ----- 寫入 -----

  /** 之前查不到匯率的，再查一次。 */
  async fillRates() {
    const { expenses, repayments } = this.#records;
    const home = this.#setting.home.name;
    const missing = [
      ...expenses.filter(({ rate }) => rate === null).map(each => [each, each]),
      ...repayments.filter(({ rate }) => rate === null).map(each => [each, { date: each.date, currency: home, pay: CASH }])
    ];
    for (const [record, wanted] of missing) {
      const found = await this.#rates.find(wanted);
      if (found) Object.assign(record, { rate: found.rate, rateSource: found.source });
    }
    if (missing.length) await this.#save();
  }

  /** 回傳在第幾列。askedBy 是說有人要多出的人，沒有就不用給。 */
  async addExpense({ share, extra, payer, paid, askedBy, ...details }) {
    const found = await this.#rates.find(details);
    const { date, item, type, amount, currency, pay, flag, stop } = details;
    const person = this.#member(payer);
    const expense = this.#em.create(Expense, {
      ...{ date, item, type, amount, currency, pay, flag, stop },
      rate: found?.rate ?? null,
      rateSource: found?.source ?? '',
      payer: person,
      settling: person ? '' : payer || NOBODY,
      askedBy: this.#member(askedBy)
    });
    share.forEach(name => {
      const more = extra[name];
      this.#em.create(Share, {
        expense,
        member: this.#member(name),
        extra: more?.amount ?? null,
        extraCurrency: more?.currency ?? ''
      });
    });
    if (paid) this.#createPayment(expense, paid);
    await this.#em.flush();
    const { place } = expense;
    await this.#reload();
    return place;
  }

  async removeExpense({ date, item, type, amount, currency, pay, payer, extra }) {
    const wanted = { date, item, type, amount, currency, pay, payer: payer || NOBODY };
    const found = this.expenses().findLast(each => isSameRecord(each, wanted) && isSameExtra(each.extra, extra));
    await this.#remove(found && this.#expense(found));
  }

  async addPayment(order, payment) {
    this.#createPayment(this.#expense(order), payment);
    await this.#save();
  }

  #createPayment(expense, { date, name, amount, currency, pay }) {
    this.#em.create(Payment, { expense, member: this.#member(name), date, amount, currency, pay });
  }

  removePayment(order, { row }) {
    return this.#remove(
      this.#expense(order)
        .payments.getItems()
        .find(({ place }) => place === row)
    );
  }

  setStop(expense, stop) {
    return this.#change(expense, { stop });
  }

  /** 改一個人要多出的錢，money 是 null 代表拿掉。flag 是還有沒有別人要多出，都沒有了就不用記是誰說的。 */
  async setExtra(order, { name, money, flag }) {
    const share = this.#expense(order)
      .shares.getItems()
      .find(({ member }) => member.name === name);
    Object.assign(share, { extra: money?.amount ?? null, extraCurrency: money?.currency ?? '' });
    await this.setFlag(order, flag);
  }

  setFlag(order, flag) {
    return this.#change(order, { flag, ...(!flag && { askedBy: null }) });
  }

  removeOrder(order) {
    return this.#remove(this.#expense(order));
  }

  async addRepayment({ date, from, to, amount, currency, method, items, settles, rate }) {
    const found = await this.#rates.forRepayment({ date, settles, rate });
    const repayment = this.#em.create(Repayment, {
      ...{ date, amount, currency, method },
      from: this.#member(from),
      to: this.#member(to),
      rate: found?.rate ?? null,
      rateSource: found?.source ?? ''
    });
    items.forEach(each => this.#em.create(Settlement, { repayment, ...each }));
    await this.#save();
  }

  async removeRepayment({ date, from, to, amount, currency, items }) {
    const wanted = { date, from, to, amount, currency };
    const at = this.repayments().findLastIndex(each => isSameRecord(each, wanted) && isSameItems(each.items, items));
    await this.#remove(this.#records.repayments[at]);
  }

  async #change(expense, details) {
    Object.assign(this.#expense(expense), details);
    await this.#save();
  }

  async #remove(record) {
    if (!record) throw new RequestError('找不到這一筆，可能已經有人改過了。');
    this.#em.remove(record);
    await this.#save();
  }

  #expense({ row }) {
    return this.#records.expenses.find(({ place }) => place === row);
  }
}
