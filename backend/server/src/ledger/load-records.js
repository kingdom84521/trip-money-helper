import {
  Expense,
  ExpenseSchema,
  Member,
  Payment,
  PaymentSchema,
  Repayment,
  RepaymentSchema,
  TO_SHOW
} from '../models/records.js';
import { EVERYONE, NOBODY, PAYS } from './terms.js';

const byId = (a, b) => a.id - b.id;
const byPlace = (a, b) => a.place - b.place;
const isKnown = member => typeof member?.name === 'string'; // 寫了沒有的代號，就只有代號，沒有名字
const labelOf = ({ meta }, { id }) => `${meta.tableName} 代號 ${id}`;

/** 不是從網站記的（例如 AI 直接寫進資料表），要先看齊不齊全，才能排到看得到的分頁。 */
class Checker {
  #types;
  #methods;
  #currencies;

  constructor({ types, methods, home, there }) {
    this.#types = types;
    this.#methods = methods;
    this.#currencies = [there, home].filter(Boolean).map(({ name }) => name);
  }

  #isMoney(amount, currency) {
    return typeof amount === 'number' && amount > 0 && this.#currencies.includes(currency);
  }

  #isShare({ member, extra, extraCurrency }) {
    return isKnown(member) && (extra === null || this.#isMoney(extra, extraCurrency));
  }

  isPayment({ member, date, amount, currency, pay }) {
    return isKnown(member) && Boolean(date) && this.#isMoney(amount, currency) && PAYS.includes(pay);
  }

  isExpense({ date, item, type, amount, currency, pay, payer, settling, shares }) {
    const people = shares.getItems();
    const isPaid = payer ? isKnown(payer) && !settling : [NOBODY, EVERYONE].includes(settling);
    const isFilled = Boolean(date && item) && this.#types.includes(type) && PAYS.includes(pay);
    return (
      isFilled && isPaid && this.#isMoney(amount, currency) && people.length > 0 && people.every(each => this.#isShare(each))
    );
  }

  isRepayment({ date, from, to, amount, currency, method, settlements }) {
    const isPair = isKnown(from) && isKnown(to) && from !== to;
    const isClear = settlements.getItems().every(each => each.date && each.item && this.#isMoney(each.amount, each.currency));
    return isPair && isClear && Boolean(date) && this.#isMoney(amount, currency) && this.#methods.includes(method);
  }
}

/** 已經看得到的照舊，新的看齊不齊全。 */
function sortOut(list, isComplete) {
  const fresh = list.filter(({ place }) => !place).sort(byId);
  const added = fresh.filter(isComplete);
  return {
    shown: [...list.filter(({ place }) => place), ...added],
    added,
    incomplete: fresh.filter(each => !added.includes(each))
  };
}

/** 讀出成員、消費和還錢。別的地方直接寫進資料表的，齊全的就排進看得到的分頁，不齊全的列在 incomplete，先不算。 */
export async function loadRecords(em, setting) {
  const checker = new Checker(setting);
  const members = await em.find(Member, {});
  const expenses = sortOut(
    await em.find(Expense, {}, { populate: ['payer', 'askedBy', 'shares.member', 'payments.member'] }),
    each => checker.isExpense(each)
  );
  const payments = sortOut(
    await em.find(Payment, {}, { populate: ['member'] }),
    each => expenses.shown.includes(each.expense) && each.expense.settling === EVERYONE && checker.isPayment(each)
  );
  const repayments = sortOut(await em.find(Repayment, {}, { populate: ['from', 'to', 'settlements'] }), each =>
    checker.isRepayment(each)
  );
  const added = [expenses, payments, repayments].flatMap(each => each.added);
  added.forEach(each => Object.assign(each, { place: TO_SHOW }));
  if (added.length) await em.flush();
  return {
    members,
    expenses: expenses.shown.sort(byPlace),
    repayments: repayments.shown.sort(byPlace),
    incomplete: [
      ...expenses.incomplete.map(each => labelOf(ExpenseSchema, each)),
      ...payments.incomplete.map(each => labelOf(PaymentSchema, each)),
      ...repayments.incomplete.map(each => labelOf(RepaymentSchema, each))
    ]
  };
}
