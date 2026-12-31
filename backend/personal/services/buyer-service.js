import {
  accountState,
  buyerAccounts,
  costOf,
  describeFeeRule,
  feePerPiece,
  FeeRule,
  findFeeRule,
  purchaseTotals,
  settlementAmount,
  totalFee
} from '../domain/purchase-accounts.js';
import { isPending, nextWishOf, PurchaseKind, quantityOf } from '../domain/purchase.js';

const describeQuantity = purchase => (quantityOf(purchase) > 1 ? ` ×${quantityOf(purchase)}` : '');

/** 跟每個委託人算錢：要收多少、代購費、收到了沒，以及給他的明細。 */
export class BuyerService {
  #contexts;
  #purchases;
  #goods;
  #createId;

  /** purchases 是存資料的地方，goods 是 PurchaseService。 */
  constructor({ contexts, purchases, goods, createId }) {
    this.#contexts = contexts;
    this.#purchases = purchases;
    this.#goods = goods;
    this.#createId = createId;
  }

  totals(tripId) {
    const { purchases, money } = this.#contexts.of(tripId);
    const totals = purchaseTotals(purchases, money);
    return { ...totals, accounts: totals.accounts.map(account => this.#describe(account, money)) };
  }

  account(tripId, who) {
    const { purchases, money } = this.#contexts.of(tripId);
    const account = buyerAccounts(purchases, money).find(found => found.who === who);
    return account && this.#describe(account, money);
  }

  cost(purchase) {
    return costOf(purchase, this.#contexts.of(purchase.trip).money);
  }

  /** 把差額記成一筆收款。收太多的時候記成退回去的。 */
  settleAccount(tripId, who, date) {
    const { purchases, money } = this.#contexts.of(tripId);
    const account = buyerAccounts(purchases, money).find(found => found.who === who);
    const amount = settlementAmount(account);
    this.#purchases.save({
      id: this.#createId(),
      trip: tripId,
      kind: PurchaseKind.RECEIVED,
      who,
      amount: String(Math.abs(amount)),
      isRefund: amount < 0,
      currency: money.local,
      date,
      rate: money.cashRate
    });
  }

  reopenAccount(tripId, who) {
    this.account(tripId, who).got.forEach(entry => this.#goods.remove(entry.id));
  }

  feeRule(tripId, who) {
    const { purchases, money } = this.#contexts.of(tripId);
    const currency = money.cashRate ? money.home : money.local; // 沒有匯率就不能用台幣算
    const blank = {
      id: this.#createId(),
      trip: tripId,
      kind: PurchaseKind.RULE,
      who,
      how: FeeRule.NONE,
      pct: '10',
      low: '',
      lowCurrency: currency,
      each: '',
      eachCurrency: currency
    };
    return { ...blank, rate: money.cashRate, ...findFeeRule(purchases, who) };
  }

  previewFee(rule) {
    const { items, money } = this.#contexts.of(rule.trip);
    const own = items.filter(item => item.who === rule.who && !item.none);
    const pieces = own.map(item => ({
      item,
      each: feePerPiece(rule, item, money),
      total: feePerPiece(rule, item, money) * quantityOf(item)
    }));
    return { total: totalFee(rule, own, money), pieces };
  }

  saveFeeRule(rule) {
    const { money } = this.#contexts.of(rule.trip);
    if (rule.how !== FeeRule.NONE) this.#purchases.save({ ...rule, rate: money.cashRate || rule.rate });
    else if (this.#goods.find(rule.id)) this.#goods.remove(rule.id);
  }

  /** 傳給委託人的明細。固定寫當地的錢，最後再寫大約多少本國的錢。 */
  statement(tripId, who) {
    const { money } = this.#contexts.of(tripId);
    const account = this.account(tripId, who);
    const local = amount => money.withUnit(amount, money.local);
    const goods = account.own.map(item => `${item.name}${describeQuantity(item)}：${this.#statementLine(item, local)}`);
    const shipping = account.shipping.map(({ fee, cost }) => `${fee.name}：${local(cost)}`);
    const charge = account.charge > 0 ? [`代購費（${account.ruleText}）：${local(account.charge)}`] : [];
    const home = !money.isSingle && money.cashRate ? `，大約 ${money.withUnit(account.total * money.cashRate, money.home)}` : '';
    return ['幫你買的東西：', ...goods, ...shipping, ...charge, `總共 ${local(account.total)}${home}。`].join('\n');
  }

  #statementLine(item, local) {
    if (item.none) return '都沒有賣，沒有買';
    if (!isPending(item)) return local(this.cost(item));
    const next = nextWishOf(item);
    return `${local(this.cost(item))}（還沒買，先用預期的金額${next ? `，沒有就買${next.name}` : ''}）`;
  }

  #describe(account, money) {
    return {
      ...account,
      state: accountState(account, money),
      pending: account.own.filter(isPending).length,
      ruleText: describeFeeRule(account.rule, money)
    };
  }
}
