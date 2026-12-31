import { roundToCents, sumBy, toNumber } from '../../common/numbers.js';
import { isBought, PurchaseKind, quantityOf } from './purchase.js';

/** 代購要跟每個人收多少。金額都先換成當地的錢再加。 */

export const FeeRule = Object.freeze({ NONE: 'none', PERCENT: 'pct', EACH: 'each' });

const ofKind = (purchases, kind) => purchases.filter(p => p.kind === kind);
const unique = list => [...new Set(list)];
/** 換算幣別會有零頭，差不到這個數字就當作沒有差。 */
const slackOf = money => money.tolerance(money.local) * 2;

/** 有實際花費就用實際的，還沒買就用預期的。 */
export function costOf(purchase, money) {
  return isBought(purchase)
    ? money.toLocal(toNumber(purchase.real), purchase.realCurrency || purchase.currency, purchase.rate)
    : money.toLocal(toNumber(purchase.amount), purchase.currency, purchase.rate);
}

const amountOf = (entry, money) => money.toLocal(toNumber(entry.amount), entry.currency, entry.rate);
/** isRefund 是收太多、退回去的錢。 */
const receivedOf = (entry, money) => (entry.isRefund ? -1 : 1) * amountOf(entry, money);

/** 每一件收多少代購費。沒有賣的不收，運費不算在內。 */
export function feePerPiece(rule, purchase, money) {
  if (!rule || rule.how === FeeRule.NONE || purchase.none) return 0;
  if (rule.how === FeeRule.EACH) return money.toLocal(toNumber(rule.each), rule.eachCurrency, rule.rate);
  const share = ((costOf(purchase, money) / quantityOf(purchase)) * toNumber(rule.pct)) / 100;
  return Math.max(share, money.toLocal(toNumber(rule.low), rule.lowCurrency, rule.rate));
}

export const totalFee = (rule, items, money) => sumBy(items, item => feePerPiece(rule, item, money) * quantityOf(item));

export function describeFeeRule(rule, money) {
  if (!rule || rule.how === FeeRule.NONE) return '不收';
  return rule.how === FeeRule.EACH
    ? `每件 ${money.withUnit(toNumber(rule.each), rule.eachCurrency)}`
    : `東西的 ${toNumber(rule.pct)}%`;
}

export const findFeeRule = (purchases, who) => ofKind(purchases, PurchaseKind.RULE).find(rule => rule.who === who);

/** 運費照東西的金額比例分；都還沒有金額就平均分。 */
function shippingPart(who, items) {
  const buyers = unique(items.filter(item => !item.none).map(item => item.who));
  if (!buyers.includes(who.name)) return 0;
  return who.allGoods ? who.goods / who.allGoods : 1 / buyers.length;
}

/** 有東西或運費要算的人，加上東西都刪掉了、但是收過的錢還沒退的人。 */
function peopleIn({ items, fees, received }, money) {
  const paid = who =>
    sumBy(
      received.filter(entry => entry.who === who),
      entry => receivedOf(entry, money)
    );
  const waiting = received.map(entry => entry.who).filter(who => Math.abs(paid(who)) > slackOf(money));
  return unique([...[...items, ...fees].map(p => p.who).filter(Boolean), ...waiting]);
}

export function buyerAccounts(purchases, money) {
  const items = ofKind(purchases, PurchaseKind.ITEM);
  const fees = ofKind(purchases, PurchaseKind.FEE);
  const received = ofKind(purchases, PurchaseKind.RECEIVED);
  const allGoods = sumBy(items, item => costOf(item, money));

  return peopleIn({ items, fees, received }, money).map(who => {
    const own = items.filter(item => item.who === who);
    const goods = sumBy(own, item => costOf(item, money));
    const part = shippingPart({ name: who, goods, allGoods }, items);
    const shipping = fees
      .map(fee => ({ fee, part: fee.who ? Number(fee.who === who) : part }))
      .filter(share => share.part)
      .map(share => ({ ...share, cost: amountOf(share.fee, money) * share.part }));
    const rule = findFeeRule(purchases, who);
    const charge = totalFee(rule, own, money);
    const got = received.filter(entry => entry.who === who);
    const total = goods + charge + sumBy(shipping, share => share.cost);
    return { who, own, goods, rule, charge, shipping, total, got, left: total - sumBy(got, entry => receivedOf(entry, money)) };
  });
}

export function purchaseTotals(purchases, money) {
  const accounts = buyerAccounts(purchases, money);
  return {
    accounts,
    goods: sumBy(ofKind(purchases, PurchaseKind.ITEM), item => costOf(item, money)),
    shipping: sumBy(ofKind(purchases, PurchaseKind.FEE), fee => amountOf(fee, money)),
    charge: sumBy(accounts, account => account.charge),
    left: sumBy(accounts, account => Math.max(0, account.left)),
    received: sumBy(ofKind(purchases, PurchaseKind.RECEIVED), entry => receivedOf(entry, money))
  };
}

export const AccountState = Object.freeze({ OWES: 'owes', SETTLED: 'settled', REFUND: 'refund', NOTHING: 'nothing' });

/** 還要收、已經結清，還是收太多要退。 */
export function accountState(account, money) {
  const slack = slackOf(money);
  if (account.left > slack) return AccountState.OWES;
  if (account.left < -slack) return AccountState.REFUND;
  return account.got.length ? AccountState.SETTLED : AccountState.NOTHING;
}

/** 把差額記成一筆收款，之後就結清。收太多的時候是負的，代表退回去。 */
export const settlementAmount = account => roundToCents(account.left);
