import { toNumber } from '../../common/numbers.js';
import { settlePurchase } from './purchase.js';

/** 記帳的時候選了哪幾樣代購，那幾樣就是買了；沒有選的回到還沒買。代購的實際花費只從這裡來。 */

const buy = (purchase, record, amount) => ({
  ...purchase,
  real: amount,
  realCurrency: record.currency,
  rate: record.rate,
  expense: record.id,
  planned: purchase.planned || { date: purchase.date, stop: purchase.stop }, // 原本打算哪一天在哪裡買，不買了才回得去
  date: record.date,
  stop: record.stop || purchase.stop
});

/** 回到還沒買。 */
export const release = purchase => {
  const { expense, planned, ...rest } = purchase;
  return settlePurchase({ ...rest, ...planned, real: '' });
};

const isSamePurchase = (a, b) =>
  toNumber(a.real) === toNumber(b.real) &&
  a.realCurrency === b.realCurrency &&
  a.rate === b.rate &&
  a.expense === b.expense &&
  a.date === b.date &&
  a.stop === b.stop;

/** 這筆帳存了以後，有哪些代購要跟著改。record 是 null 就是帳刪掉了。 */
export function purchasesAfterRecord(purchases, recordId, record) {
  const amounts = new Map((record?.bought || []).map(item => [item.id, item.amount]));
  const bought = purchases
    .filter(purchase => amounts.has(purchase.id))
    .map(purchase => ({ before: purchase, after: buy(purchase, record, amounts.get(purchase.id)) }));
  const released = purchases.filter(purchase => purchase.expense === recordId && !amounts.has(purchase.id)).map(release);
  return [...bought.filter(({ before, after }) => !isSamePurchase(before, after)).map(({ after }) => after), ...released];
}
