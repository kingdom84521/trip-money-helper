import {
  addWish,
  chooseWish,
  isPending,
  markSoldOut,
  moveWishUp,
  photosOf,
  PurchaseKind,
  removeWish,
  settlePurchase,
  tidyPurchase
} from '../domain/purchase.js';
import { release } from '../domain/purchase-link.js';

/** 代購：幫別人買的東西和運費。只有自己看得到。 */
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

  /** 買它的那一筆帳還在，那些錢就變成自己花的。 */
  #forgetInRecord({ id, expense }) {
    const record = expense && this.#records.find(expense);
    if (record?.bought) this.#records.save({ ...record, bought: record.bought.filter(item => item.id !== id) });
  }

  /** 填的時候圖片可能剛好存到雲端硬碟了，要留著存好的那一份。 */
  #withSavedPhotos(purchase, previous) {
    const saved = new Map(photosOf(previous || {}).map(photo => [photo.id, photo]));
    const refresh = wish => ({ ...wish, photos: (wish.photos || []).map(photo => saved.get(photo.id) || photo) });
    if (purchase.kind !== PurchaseKind.ITEM) return purchase;
    return purchase.wishes ? { ...refresh(purchase), wishes: purchase.wishes.map(refresh) } : refresh(purchase);
  }
}
