import { sumBy, toNumber } from '../../common/numbers.js';

/** 日本的免稅購物：同一家店同一天，未稅滿 5,000 日圓才能退。 */
export const TAX_CURRENCY = '日圓';
export const TaxRate = Object.freeze({ STANDARD: '10%', REDUCED: '8%', MIXED: '兩種都有' });
export const TAX_RATES = Object.values(TaxRate);
export const RefundState = Object.freeze({
  INCOMPLETE: '待填',
  BELOW_THRESHOLD: '未達門檻',
  AWAITING_CUSTOMS: '等海關確認',
  CONFIRMED: '海關已確認',
  RECEIVED: '已收到'
});

const THRESHOLD = 5000;
const STANDARD_PERCENT = 10;
const REDUCED_PERCENT = 8;

const localName = (record, money) => record.out || money.local;

/** 這筆花了多少日圓。當地不是用日圓的，就不能退。 */
export function yenAmount(record, money) {
  if (localName(record, money) !== TAX_CURRENCY) return 0;
  const amount = toNumber(record.amount);
  if (record.currency === TAX_CURRENCY) return amount;
  const rate = money.rateFor(record);
  return rate ? amount / rate : 0;
}

export function reducedRateAmount(record, money) {
  const total = yenAmount(record, money);
  if (record.tax === TaxRate.REDUCED) return total;
  return record.tax === TaxRate.MIXED ? Math.min(total, toNumber(record.low)) : 0;
}

/** 付的是含稅價，拆成未稅和稅。 */
function splitTax(record, money) {
  const total = yenAmount(record, money);
  const reduced = reducedRateAmount(record, money);
  const tax = Math.floor(
    ((total - reduced) * STANDARD_PERCENT) / (100 + STANDARD_PERCENT) + (reduced * REDUCED_PERCENT) / (100 + REDUCED_PERCENT)
  );
  return { net: total - tax, tax };
}

export function expectedRefund(record, money) {
  const { net, tax } = splitTax(record, money);
  const fee = record.feeUnit === '%' ? (net * toNumber(record.fee)) / 100 : toNumber(record.fee);
  return Math.max(0, Math.floor(tax - fee));
}

const shopKey = record => `${record.date} ${record.store.trim()}`;
const isReceived = record => record.got !== undefined;

function stateOf(records, shortfall) {
  if (shortfall > 0) return RefundState.BELOW_THRESHOLD;
  if (records.every(isReceived)) return RefundState.RECEIVED;
  return records.every(record => record.customs) ? RefundState.CONFIRMED : RefundState.AWAITING_CUSTOMS;
}

/** 同一家店同一天算在一起，新的在前面。 */
export function refundShops(records, money) {
  const groups = groupByKey(records.filter(isClaimable), shopKey);
  return [...groups]
    .map(([key, list]) => {
      const shortfall = THRESHOLD - sumBy(list, record => splitTax(record, money).net);
      return {
        key,
        date: list[0].date,
        store: list[0].store.trim(),
        list,
        shortfall,
        state: stateOf(list, shortfall),
        paid: sumBy(list, record => yenAmount(record, money)),
        refund: sumBy(list, record => (isReceived(record) ? record.got : expectedRefund(record, money)))
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

const isClaimable = record => record.refund && record.store.trim() && toNumber(record.amount);

function groupByKey(list, keyOf) {
  const groups = new Map();
  list.forEach(item => groups.set(keyOf(item), [...(groups.get(keyOf(item)) || []), item]));
  return groups;
}

export const isAwaitingRefund = shop => ![RefundState.BELOW_THRESHOLD, RefundState.RECEIVED].includes(shop.state);

export function refundStateOf(record, shops) {
  return shops.find(shop => shop.key === shopKey(record))?.state || RefundState.INCOMPLETE;
}

/** 照每一筆預計的金額，分配實際收到的錢；零頭放在最後一筆。 */
export function distributeRefund(records, received, money) {
  const expected = sumBy(records, record => expectedRefund(record, money));
  let left = received;
  return records.map((record, index) => {
    const isLast = index === records.length - 1;
    const got = isLast ? left : Math.round(expected ? (received * expectedRefund(record, money)) / expected : 0);
    left -= got;
    return { ...record, got };
  });
}
