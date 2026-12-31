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
import {
  addWish,
  chooseWish,
  isPending,
  markSoldOut,
  moveWishUp,
  nextWishOf,
  photosOf,
  PurchaseKind,
  quantityOf,
  removeWish,
  settlePurchase,
  tidyPurchase
} from '../domain/purchase.js';
import { release } from '../domain/purchase-link.js';

const describeQuantity = purchase => (quantityOf(purchase) > 1 ? ` ×${quantityOf(purchase)}` : '');

/** 代購：幫別人買的東西、運費、代購費和收款。只有自己看得到。 */
export class PurchaseService {
  #contexts;
  #purchases;
  #photos;
  #account;
  #records;
  #createId;

  constructor({ contexts, purchases, records, photos, account, createId }) {
    this.#contexts = contexts;
    this.#purchases = purchases;
    this.#records = records;
    this.#photos = photos;
    this.#account = account;
    this.#createId = createId;
  }

  find(id) {
    return this.#purchases.find(id);
  }

  items(tripId) {
    return this.#contexts.of(tripId).items;
  }

  /** 記帳的時候可以選的：還沒買的，加上這筆帳原本就選的。要在這一站買的排前面。 */
  choices(tripId, { recordId, date, stop }) {
    const isHere = item => item.date === date && item.stop === stop;
    return this.items(tripId)
      .filter(item => isPending(item) || (recordId && item.expense === recordId))
      .sort((a, b) => Number(isHere(b)) - Number(isHere(a)));
  }

  shippingFees(tripId) {
    return this.#contexts.of(tripId).purchases.filter(purchase => purchase.kind === PurchaseKind.FEE);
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

  draft(tripId, { who = '', date = '', stop = '' } = {}) {
    const { local } = this.#contexts.of(tripId).money;
    const blank = { name: '', price: '', qty: '1', amount: '', currency: local, photos: [] };
    return {
      ...blank,
      id: this.#createId(),
      trip: tripId,
      kind: PurchaseKind.ITEM,
      who,
      real: '',
      realCurrency: local,
      date,
      stop
    };
  }

  draftFee(tripId) {
    const { local } = this.#contexts.of(tripId).money;
    return { id: this.#createId(), trip: tripId, kind: PurchaseKind.FEE, name: '', amount: '', currency: local, who: '' };
  }

  save(purchase) {
    const { money } = this.#contexts.of(purchase.trip);
    const previous = this.#purchases.find(purchase.id);
    const rate = purchase.rate || money.cashRate;
    const tidied = purchase.kind === PurchaseKind.ITEM ? tidyPurchase({ ...purchase, rate }) : { ...purchase, rate };
    const kept = photosOf(tidied).map(photo => photo.id);
    this.#photos.discard(photosOf(previous || {}).filter(photo => !kept.includes(photo.id)));
    return this.#purchases.save(this.#withSavedPhotos(tidied, previous));
  }

  remove(id) {
    const purchase = this.#purchases.find(id);
    if (!purchase) return;
    this.#photos.discard(photosOf(purchase));
    this.#forgetInRecord(purchase);
    this.#purchases.remove(id);
    this.#account.update(account => ({ removed: [...account.removed, id] }));
  }

  setSoldOut(id, index, soldOut) {
    return this.#purchases.save(markSoldOut(this.#purchases.find(id), index, soldOut));
  }

  choose(id, index) {
    return this.#purchases.save(chooseWish(this.#purchases.find(id), index));
  }

  /** 改版以前直接填了實際花費、沒有對到哪一筆帳的，可以改回還沒買。 */
  markUnbought(id) {
    return this.#purchases.save(release(this.#purchases.find(id)));
  }

  /** 還原成之前的樣子，給「復原」用。 */
  restore(purchase) {
    return this.#purchases.save(purchase);
  }

  editing = Object.freeze({
    settle: settlePurchase,
    addWish: purchase => addWish(purchase, this.#createId),
    removeWish,
    moveWishUp
  });

  /** 把差額記成一筆收款。收太多的時候金額是負的，代表退回去。 */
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
    this.account(tripId, who).got.forEach(entry => this.remove(entry.id));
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
    else if (this.#purchases.find(rule.id)) this.remove(rule.id);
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

  /** 買它的那一筆帳還在，那些錢就變成自己花的。 */
  #forgetInRecord({ id, expense }) {
    const record = expense && this.#records.find(expense);
    if (record?.bought) this.#records.save({ ...record, bought: record.bought.filter(item => item.id !== id) });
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

  /** 填的時候圖片可能剛好存到雲端硬碟了，要留著存好的那一份。 */
  #withSavedPhotos(purchase, previous) {
    const saved = new Map(photosOf(previous || {}).map(photo => [photo.id, photo]));
    const refresh = wish => ({ ...wish, photos: (wish.photos || []).map(photo => saved.get(photo.id) || photo) });
    if (purchase.kind !== PurchaseKind.ITEM) return purchase;
    return purchase.wishes ? { ...refresh(purchase), wishes: purchase.wishes.map(refresh) } : refresh(purchase);
  }
}
