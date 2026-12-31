import { CASH } from '../../common/currency-book.js';
import { formatTyped, sumBy, toNumber } from '../../common/numbers.js';
import { PaidState, partialPayment, proxyTotal } from './expense-ledger.js';
import { TaxRate } from './tax-refund.js';

/**
 * 自己記的一筆帳，填到一半和存起來的都是這一種。
 *   split 要不要跟別人分；opened 是放進團裡之後的那一筆；changed 是自己改過「我付了多少」；settled 是當場各付各的。
 *   bought 是這筆裡幫別人買的：[{ id 哪一樣代購, amount }]，剩下的是自己的。
 *   auto 是日期和地點跟著現在走，還沒有自己改過。
 */
export function createRecord({ id, tripId, date, stop, members, money }) {
  return {
    id,
    trip: tripId,
    amount: '',
    currency: money.local,
    out: money.local,
    item: '',
    type: '',
    pay: CASH,
    date,
    stop,
    auto: true,
    rate: 0,
    split: false,
    share: [...members],
    paid: PaidState.FULL,
    mine: '',
    mineCurrency: '',
    changed: false,
    settled: false,
    flag: false,
    opened: null,
    bought: [],
    refund: false,
    store: '',
    tax: TaxRate.STANDARD,
    low: '',
    fee: '',
    feeUnit: '%',
    customs: false
  };
}

const tidy = text => text.replace(/\s+/g, ' ').trim();
const OVERPAID_SLACK = 1.001; // 換算幣別會有零頭
const NEARLY_ALL = 0.001;

/** 自己付了多少，換成跟總金額一樣的幣別。沒有改過就是全付，會跟著總金額變。 */
export function paidByMe(record, money) {
  const amount = toNumber(record.amount);
  if (record.settled) return amount / (record.share.length || 1);
  return record.changed ? partialPayment(record, money) : amount;
}

/** 是付清、付一部分還是還沒付，看數字就知道，不用自己選。 */
export function paidState(record, money) {
  if (record.settled || !record.changed) return PaidState.FULL;
  const paid = paidByMe(record, money);
  const amount = toNumber(record.amount);
  const slack = (record.mineCurrency || record.currency) === record.currency ? 0 : amount * NEARLY_ALL;
  if (paid <= 0) return PaidState.NONE;
  return paid >= amount - slack ? PaidState.FULL : PaidState.PART;
}

export const isOnlyMine = (record, me) => !me || (record.share.length === 1 && record.share[0] === me);

/** 這一筆裡有多少是自己的（扣掉幫別人買的）。 */
export const ownAmount = record => toNumber(record.amount) - proxyTotal(record);

/** 只有自己分、自己也付清了，就跟別人沒有關係，不用送到團裡。 */
function isPrivateRecord(record, { me, members, money }) {
  if (!record.split || !members.length) return true;
  return isOnlyMine(record, me) && paidState(record, money) === PaidState.FULL;
}

const tidyBought = record => (record.bought || []).map(({ id, amount }) => ({ id, amount: formatTyped(amount) }));

const keepToMyself = (record, me) => ({
  split: false,
  paid: PaidState.FULL,
  share: me ? [me] : record.share,
  bought: tidyBought(record)
});
const shareWithOthers = (record, money) => ({ split: true, paid: paidState(record, money), bought: [] });

/** 存之前整理。 */
export function tidyRecord(record, { me, members, money }) {
  const { auto, ...rest } = record;
  const alone = isOnlyMine(rest, me);
  return {
    ...rest,
    ...(isPrivateRecord(rest, { me, members, money }) ? keepToMyself(rest, me) : shareWithOthers(rest, money)),
    item: tidy(rest.item),
    flag: !alone && rest.flag,
    settled: !alone && rest.settled,
    rate: rest.rate || money.rates[rest.pay] || 0,
    ...(!rest.refund && { customs: false, got: undefined })
  };
}

/** 存在手機的最低要求。沒有問題就回傳空字串。 */
export function validateRecord(record) {
  if (!toNumber(record.amount)) return '請先填金額。';
  if (!record.date) return '請選哪一天。';
  const bought = record.bought || [];
  if (bought.some(item => !toNumber(item.amount))) return '請填每一樣代購花了多少。';
  return sumBy(bought, item => toNumber(item.amount)) > toNumber(record.amount) ? '代購的金額加起來超過這筆帳了。' : '';
}

/** 要放進團裡讓大家分，還要多填的。 */
export function validateSplit(record, money) {
  if (!record.item.trim()) return '請填買了什麼。';
  if (!record.type) return '請選類別。';
  if (!record.settled && paidByMe(record, money) > toNumber(record.amount) * OVERPAID_SLACK) return '你付的錢超過總金額了。';
  return record.share.length ? '' : '請選誰要一起分。';
}

/** 會影響大家分攤的內容。這些變了，就要從團裡拿回來重新分。 */
export function splitFingerprint(record) {
  if (!record.split) return '';
  const { amount, currency, item, type, pay, date, trip, paid, mine, mineCurrency, share, flag, settled } = record;
  const part = paid === PaidState.PART ? [toNumber(mine), mineCurrency] : 0;
  return JSON.stringify([
    toNumber(amount),
    currency,
    item.trim(),
    type,
    pay,
    date,
    trip,
    paid,
    part,
    share,
    flag,
    Boolean(settled)
  ]);
}

const namesIn = (expense, nameOf) =>
  expense && {
    ...expense,
    ...(expense.payer && { payer: nameOf(expense.payer) }),
    ...(expense.by && { by: nameOf(expense.by) }),
    ...(expense.share && { share: expense.share.map(nameOf) }),
    ...(expense.sent && { sent: namesIn(expense.sent, nameOf) })
  };

/** 這一團有人改了名字。沒有用到那個名字就回傳原本的那一筆。 */
export function renameInRecord(record, tripId, nameOf) {
  const next = {
    ...record,
    ...(record.trip === tripId && { share: record.share.map(nameOf) }),
    ...(record.opened?.trip === tripId && { opened: namesIn(record.opened, nameOf) })
  };
  return JSON.stringify(next) === JSON.stringify(record) ? record : next;
}
