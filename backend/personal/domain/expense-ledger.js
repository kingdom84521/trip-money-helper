import { sumBy, toNumber } from '../../common/numbers.js';
import { isPaidByEveryone, isSameExpense, personalPart } from './shared-order.js';

/**
 * 我的花費：自己在這支手機記的，加上團裡跟自己有關的，合成一份清單。畫面和試算表都用這一份。
 * @typedef {object} ExpenseEntry
 * @property {string} id
 * @property {number} amount 原本付的總金額
 * @property {number} paid 我付的
 * @property {number|null} share 我分擔的，還沒分攤就是 null
 * @property {number} refunded 已經拿到的退稅，是當地的錢
 * @property {number} proxy 其中有多少是幫別人買的
 * @property {object} [record] 自己記的那一筆
 * @property {object} [order] 團裡的那一筆
 */

export const PaidState = Object.freeze({ FULL: '全部', PART: '一部分', NONE: '還沒付' });

/** 填了「我付了一部分」的時候，換成跟總金額一樣的幣別。 */
export function partialPayment(record, money) {
  const currency = record.mineCurrency || record.currency;
  const paid = toNumber(record.mine);
  if (currency === record.currency) return paid;
  const rate = record.rate || money.rates[money.payForRate(record)] || 0;
  return rate ? money.convertAt(paid, currency, record.currency, rate) : 0;
}

function paidInRecord(record, money) {
  const amount = toNumber(record.amount);
  if (record.split && record.settled) return amount / (record.share.length || 1);
  if (!record.split || record.paid === PaidState.FULL) return amount;
  return record.paid === PaidState.NONE ? 0 : partialPayment(record, money);
}

export const proxyTotal = record => sumBy(record.bought || [], bought => toNumber(bought.amount));

function entryOf(record, money) {
  const amount = toNumber(record.amount);
  return {
    id: record.id,
    record,
    date: record.date,
    item: record.item,
    type: record.type,
    amount,
    currency: record.currency,
    pay: record.pay,
    rate: money.rateFor(record),
    localCurrency: record.out || money.local,
    paid: paidInRecord(record, money),
    share: record.split ? null : amount,
    refunded: record.got ?? 0,
    proxy: proxyTotal(record),
    stop: record.stop || '',
    split: record.split,
    open: record.split
  };
}

/** 自己記的一筆。已經放進團裡的，分擔多少看團裡的那一筆。 */
function entryFromRecord(record, order, person) {
  const entry = entryOf(record, person.money);
  if (!order) return entry;
  const part = personalPart(order, person);
  const { payer } = record.opened;
  const isPaidByOther = Boolean(payer) && payer !== person.me; // 大家認領的，或是換過「我是誰」，團裡寫的是別人付的
  const isPaidInTrip = record.opened.open || record.settled || isPaidByOther;
  const isRefundShared = record.opened.amount < entry.amount - 0.001; // 退的錢已經從大家要分的金額扣掉了
  return {
    ...entry,
    rate: order.rate || entry.rate,
    stop: entry.stop || order.stop || '',
    open: record.split && order.open,
    share: part.share,
    paid: isPaidInTrip ? part.paid : entry.paid,
    refunded: isRefundShared ? 0 : entry.refunded
  };
}

function payerLabel(order, { me, members }) {
  if (isPaidByEveryone(order)) return '';
  if (order.payer === me) return '我';
  return members.includes(order.payer) ? order.payer : '';
}

function entryFromOrder(order, id, person) {
  const part = personalPart(order, person);
  return {
    id,
    order,
    date: order.date,
    item: order.item,
    type: order.type,
    amount: order.amount,
    currency: order.currency,
    pay: order.pay,
    rate: order.rate,
    localCurrency: person.money.local,
    paid: part.paid,
    share: part.share,
    refunded: 0,
    proxy: 0,
    stop: order.stop || '',
    split: true,
    open: order.open,
    payer: payerLabel(order, person)
  };
}

const concerns = (entry, me) => entry.paid || entry.share || (entry.order.open && entry.order.share.includes(me));
const newestFirst = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** 內容完全一樣的消費，用順序分辨。 */
function orderIds() {
  const seen = {};
  return order => {
    const key = `g:${order.date}:${order.item}:${order.amount}`;
    seen[key] = (seen[key] || 0) + 1;
    return `${key}:${seen[key]}`;
  };
}

/** person 是 { me, money, members }。 */
export function expenseEntries(records, orders, person) {
  const matched = new Set();
  const own = records.map(record => {
    const order = record.opened && orders.find(o => isSameExpense(o, record.opened) && !matched.has(o.row));
    if (order) matched.add(order.row);
    return entryFromRecord(record, order, person);
  });
  const idOf = orderIds();
  const shared = orders
    .filter(order => !matched.has(order.row))
    .map(order => entryFromOrder(order, '', person))
    .filter(entry => concerns(entry, person.me))
    .map(entry => ({ ...entry, id: idOf(entry.order) }));
  return [...own, ...shared].sort(newestFirst);
}

/** 我花了多少。還沒分攤的，先算自己付的。 */
export const spentOn = entry => (entry.share === null ? entry.paid : entry.share);

const asAmounts = entries => entries.map(entry => ({ amount: spentOn(entry), currency: entry.currency }));

export const totalsSpent = (entries, money) => money.totalsOf(asAmounts(entries));

/** 總共花了多少，扣掉已經拿到的退稅。照付錢時的幣別分開，不換算。 */
export function netTotals(entries, money) {
  const totals = totalsSpent(entries, money);
  totals[money.local] -= sumBy(entries, entry => (entry.localCurrency === money.local ? entry.refunded : 0));
  return totals;
}

export const missingDetails = record =>
  [
    !record.item.trim() && '名稱待填',
    record.split && !record.opened && '還沒開放分攤',
    record.refund && !record.store.trim() && '退稅待填'
  ].filter(Boolean);
