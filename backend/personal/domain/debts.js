import { sumBy } from '../../common/numbers.js';
import { isPaidByEveryone, isSameExpense, orderSlack, shareOf } from './shared-order.js';

/**
 * 一起的團誰欠誰。每一筆消費還欠多少由試算表那邊算好（owing），這裡只整理成跟自己有關的樣子。
 * @typedef {{ row: number, item: string, date: string, currency: string, rate: number, from: string, to: string, due: number, left: number }} OwedLine
 */

const isSameItem = (a, b) => a.item === b.item && a.date === b.date;
export const lineKey = line => `${line.row}|${line.item}|${line.date}`;

/** 換成另一種幣別，用那一筆消費當天的匯率。沒有匯率的只能看原本的。 */
export function lineAmount(line, amount, { money, currency }) {
  if (line.currency === currency || !line.rate) return { amount, currency: line.currency };
  return { amount: money.convertAt(amount, line.currency, currency, line.rate), currency };
}

export const linesOfOrder = (owing, order) => owing.filter(line => line.row === order.row && isSameItem(line, order));

/** 用哪一次還錢結清的，以及那次一起給的還有哪幾筆。 */
export function repaymentOf(line, repayments) {
  const repayment = repayments
    .filter(({ from, to, items }) => from === line.from && to === line.to && items.some(item => isSameItem(item, line)))
    .pop();
  return repayment && { repayment, together: repayment.items.filter(item => !isSameItem(item, line)).map(({ item }) => item) };
}

export const OrderState = Object.freeze({
  UNPAID: 'unpaid',
  PAID: 'paid',
  I_OWE: 'i-owe',
  THEY_OWE: 'they-owe',
  SETTLED: 'settled',
  UNRELATED: 'unrelated'
});

/** 這一筆跟自己的關係：還沒認領完、我還要給、還有人沒給我、已經結清。 */
export function orderState(order, { lines, me, money }) {
  if (order.open) return isPaidByEveryone(order) && order.left > orderSlack(order, money) ? OrderState.UNPAID : OrderState.PAID;
  const own = lines.filter(line => line.from === me || line.to === me);
  if (own.some(line => line.from === me && line.left)) return OrderState.I_OWE;
  if (own.some(line => line.to === me && line.left)) return OrderState.THEY_OWE;
  return own.length ? OrderState.SETTLED : OrderState.UNRELATED;
}

const FULL_PERCENT = 100;

export function paidPercent(order) {
  return Math.max(0, Math.min(FULL_PERCENT, FULL_PERCENT - (order.left / order.amount) * FULL_PERCENT));
}

/** 誰付了多少。只有一個人付的，就是那個人付全部。 */
export function paymentsOf(order, members) {
  if (isPaidByEveryone(order)) return order.payments;
  const { payer, amount, currency, date, pay } = order;
  return members.includes(payer) ? [{ name: payer, amount, currency, date, pay }] : [];
}

/** 自己要分擔多少；沒有要分就是 null。 */
export function myShare(order, { me, money }) {
  return order.share.includes(me) ? { amount: shareOf(order, me, money), extra: order.extra[me] } : null;
}

/** 還沒有別人認領的時候，可以整筆拿回來改。 */
export function canReopen(order, { me, members }) {
  const claimed = [...paymentsOf(order, members).map(({ name }) => name), ...Object.keys(order.extra)];
  return order.open && claimed.every(name => name === me);
}

export function findOrder({ orders, expenses }, ref) {
  const lookup = list =>
    list.find(order => order.row === ref.row && isSameExpense(order, ref)) || list.find(order => isSameExpense(order, ref));
  return lookup(orders) || lookup(expenses);
}

/** 給的錢照順序放進選的那幾筆，回傳每一筆還差多少。 */
export function shortfalls(lines, given, { money, currency }) {
  const slack = money.tolerance(currency) * lines.length;
  let left = given;
  return lines.map(line => {
    const need = lineAmount(line, line.left, { money, currency }).amount;
    const lack = Math.min(need, need - Math.max(0, left));
    left -= need;
    return given && lack > slack ? lack : 0;
  });
}

export const sumOfLines = (lines, target) => sumBy(lines, line => lineAmount(line, line.left, target).amount);
