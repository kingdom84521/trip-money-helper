import { sumBy } from '../../common/numbers.js';

/** 團裡的一筆消費。付款人是這個的時候，付了多少由每個人自己認領。 */
export const EVERYONE = '大家認領';

const AMOUNT_SLACK = 0.001;
const ORDER_SLACK = 0.6;

const inOrderCurrency = (order, entry, money) => money.convertAt(entry.amount, entry.currency, order.currency, order.rate);

export const isSameExpense = (order, ref) =>
  order.item === ref.item && order.date === ref.date && Math.abs(order.amount - ref.amount) < AMOUNT_SLACK;

export const findSame = (orders, ref) =>
  orders.find(order => order.row === ref.row && isSameExpense(order, ref)) || orders.find(order => isSameExpense(order, ref));

export const isPaidByEveryone = order => order.payer === EVERYONE;

/** 換算幣別會有零頭，差不到這個數字就當作付完了。 */
export function orderSlack(order, money) {
  const slack = ORDER_SLACK / 10 ** money.digitsOf(money.home);
  return order.currency === money.home || !order.rate ? slack : slack / order.rate;
}

/** 沒有多出的人每人分擔多少，以及某個人要分擔多少。多出的人先出多出的部分，剩下的大家平分。 */
export function shareOf(order, name, money) {
  const extras = sumBy(Object.values(order.extra), extra => inOrderCurrency(order, extra, money));
  const own = order.extra[name] ? inOrderCurrency(order, order.extra[name], money) : 0;
  return order.share.includes(name) ? (order.amount - extras) / order.share.length + own : 0;
}

function paidBy(order, name, money, members) {
  if (order.payer === name) return order.amount;
  if (isPaidByEveryone(order)) {
    return sumBy(
      order.payments.filter(payment => payment.name === name),
      payment => inOrderCurrency(order, payment, money)
    );
  }
  return members.includes(order.payer) || order.open ? 0 : shareOf(order, name, money); // 各付各的
}

/** 某個人付了多少、分擔多少，用這筆消費的幣別。還沒分攤的，分擔是 null。 */
export const personalPart = (order, { me, money, members }) => ({
  paid: paidBy(order, me, money, members),
  share: order.open ? null : shareOf(order, me, money)
});

/** a 還欠 b 多少，b 欠 a 就是負數。 */
export function balanceBetween(debts, a, b, currency) {
  const owed = (from, to) => debts.find(debt => debt.from === from && debt.to === to)?.amounts[currency] || 0;
  return owed(a, b) - owed(b, a);
}
